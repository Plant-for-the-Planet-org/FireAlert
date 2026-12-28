import {randomUUID} from 'crypto';
import {
  type AlertConfidence,
  type NotificationStatus,
  Prisma,
  type PrismaClient,
} from '@prisma/client';
import {type NextApiRequest} from 'next';
import {env} from '../../env.mjs';
import {type GeoEventInterface} from '../../Interfaces/GeoEvent';
import {type GeoEventProviderClientId} from '../../Interfaces/GeoEventProvider';
import {type IncidentNotificationMetadata} from '../../Interfaces/SiteIncidentNotifications';
import {BatchProcessor} from '../../utils/BatchProcessor';
import {EventProcessor} from '../../utils/EventProcessor';
import {GeoEventRepository} from '../GeoEvent/GeoEventRepository';
import {GeoEventService} from '../GeoEvent/GeoEventService';
import {CreateIncidentNotifications} from '../Notifications/CreateIncidentNotifications';
import createNotifications from '../Notifications/CreateNotifications';
import {SendIncidentNotifications} from '../Notifications/SendIncidentNotifications';
import {getWhatsAppProvider} from '../WhatsApp';
import sendNotifications, {
  buildAlertText,
} from '../Notifications/SendNotifications';
import {isSiteAlertMethod} from '../Notifications/NotificationRoutingConfig';
import {labelTestMessage, TEST_RUN_KEY} from '../Notifications/testRun';
import {SiteAlertRepository} from '../SiteAlert/SiteAlertRepository';
import {IncidentResolver} from '../SiteIncident/IncidentResolver';
import {SiteIncidentRepository} from '../SiteIncident/SiteIncidentRepository';
import {SiteIncidentService} from '../SiteIncident/SiteIncidentService';
import {isUsable, maskDestination} from './LookupService';

// Fire tests: an admin makes fires by hand, then runs the cron steps one by
// one. The steps use the same services as the crons in pages/api/cron, but
// only touch rows of one test (see TEST_RUN_KEY). They never call the cron
// routes, because those handle every waiting row of every user.

const HOUR = 60 * 60 * 1000;
// Same windows as site-incident-manager and CreateNotifications.
const LINK_WINDOW = 3 * HOUR;
const NOTIFY_WINDOW = 24 * HOUR;
const MAX_FIRES = 200;

/** A problem the admin can fix. The message is shown on the page. */
export class FireTestError extends Error {}

/** So the admin can see which database gets the test rows. */
export const databaseHost = (): string => {
  try {
    return new URL(env.DATABASE_PRISMA_URL ?? env.DATABASE_URL ?? '').hostname;
  } catch {
    return 'unknown';
  }
};

const inTest = (runId: string) => ({
  data: {path: [TEST_RUN_KEY], equals: runId},
});

// ---------------------------------------------------------------------------
// Step 0: pick people and sites, make fires

/** GEOSTATIONARY is left out: its alerts never lead to a notification. */
export async function getSources(prisma: PrismaClient): Promise<string[]> {
  const rows = await prisma.geoEventProvider.findMany({
    where: {clientId: {not: 'GEOSTATIONARY'}},
    distinct: ['clientId'],
    select: {clientId: true},
    orderBy: {clientId: 'asc'},
  });
  return rows.map(r => r.clientId);
}

const sitesOf = (userIds: string[]): Prisma.SiteWhereInput => ({
  deletedAt: null,
  OR: [
    {userId: {in: userIds}},
    {
      siteRelations: {
        some: {userId: {in: userIds}, isActive: true, deletedAt: null},
      },
    },
  ],
});

type MethodState = {isVerified: boolean; isEnabled: boolean};

/** Why a user with these alert methods gets no message, or null. */
function methodProblem(methods: MethodState[]): string | null {
  if (methods.some(isUsable)) return null;
  if (methods.length === 0) return 'no alert method';
  const off = methods.filter(m => !m.isEnabled).length;
  const unverified = methods.filter(m => m.isEnabled && !m.isVerified).length;
  const parts = [
    off > 0 && `${off} switched off`,
    unverified > 0 && `${unverified} not verified`,
  ].filter(Boolean);
  return `no working alert method (${parts.join(', ')})`;
}

/** Alert methods of the picked users, and the sites they can get alerts for. */
export async function getPeople(prisma: PrismaClient, userIds: string[]) {
  const [users, sites] = await Promise.all([
    prisma.user.findMany({
      where: {id: {in: userIds}, deletedAt: null},
      orderBy: {email: 'asc'},
      select: {
        id: true,
        email: true,
        name: true,
        alertMethods: {
          where: {deletedAt: null},
          orderBy: {method: 'asc'},
          select: {
            id: true,
            method: true,
            destination: true,
            isVerified: true,
            isEnabled: true,
          },
        },
      },
    }),
    prisma.site.findMany({
      where: sitesOf(userIds),
      orderBy: [{name: 'asc'}, {id: 'asc'}],
      take: 500,
      select: {
        id: true,
        name: true,
        type: true,
        isMonitored: true,
        stopAlertUntil: true,
        user: {select: {email: true}},
      },
    }),
  ]);
  return {
    users: users.map(({alertMethods, ...u}) => ({
      ...u,
      problem: methodProblem(alertMethods),
      methods: alertMethods.map(m => ({
        id: m.id,
        method: m.method,
        destination: maskDestination(m.method, m.destination),
        usable: isUsable(m),
      })),
    })),
    sites: sites.map(s => ({
      id: s.id,
      name: s.name,
      type: s.type,
      owner: s.user?.email ?? null,
      monitored: s.isMonitored,
      paused: !!s.stopAlertUntil && s.stopAlertUntil > new Date(),
    })),
  };
}

export type People = Awaited<ReturnType<typeof getPeople>>;

export interface FireInput {
  source: string;
  confidence: AlertConfidence;
  /** Fires per site. */
  count: number;
  /** When the satellite saw the fire. */
  minutesAgo: number;
  /**
   * inside: in the site. near: outside it, but in the alert radius.
   * point: at latitude and longitude, for one site only.
   */
  place: 'inside' | 'near' | 'point';
  /** Keep all fires of a site within 500 m, so they join one incident. */
  close: boolean;
  latitude?: number;
  longitude?: number;
}

type Point = {latitude: number; longitude: number};

async function pickPoints(
  prisma: PrismaClient,
  site: {id: string; name: string | null},
  fire: FireInput,
): Promise<Point[]> {
  if (fire.place === 'point') {
    if (fire.latitude === undefined || fire.longitude === undefined) {
      throw new FireTestError('Enter a latitude and a longitude.');
    }
    return [{latitude: fire.latitude, longitude: fire.longitude}];
  }

  // A Point site has no surface of its own, so "inside" uses its alert radius.
  const area =
    fire.place === 'inside'
      ? Prisma.sql`CASE WHEN s.type = 'Point' THEN s."detectionGeometry" ELSE s."originalGeometry" END`
      : Prisma.sql`ST_Difference(ST_MakeValid(s."detectionGeometry"), ST_MakeValid(s."originalGeometry"))`;
  // ST_GeneratePoints shares its points between the parts of a MultiPolygon
  // and rounds, so it can return none. Take one random part per point instead.
  const points = await prisma.$queryRaw<Point[]>`
    WITH area AS MATERIALIZED (
      SELECT ST_CollectionExtract(ST_MakeValid(${area}), 3) AS geom
      FROM "Site" s
      WHERE s.id = ${site.id}
    ),
    seed AS MATERIALIZED (
      SELECT ST_GeometryN(ST_GeneratePoints(part.geom, 1), 1) AS point
      FROM area, LATERAL ST_Dump(area.geom) part
      WHERE ST_Area(part.geom) > 0
      ORDER BY -LN(1 - RANDOM()) / ST_Area(part.geom)
      LIMIT 1
    ),
    zone AS MATERIALIZED (
      SELECT CASE
        WHEN ${fire.close} THEN ST_CollectionExtract(
          ST_Intersection(geom, ST_Buffer(point::geography, 250)::geometry), 3)
        ELSE geom
      END AS geom
      FROM area, seed
    )
    SELECT ST_Y(p.point) AS latitude, ST_X(p.point) AS longitude
    FROM GENERATE_SERIES(1, ${fire.count}::int) i, LATERAL (
      SELECT ST_GeometryN(ST_GeneratePoints(part.geom, 1), 1) AS point
      FROM zone, LATERAL ST_Dump(zone.geom) part
      WHERE ST_Area(part.geom) > 0
      ORDER BY -LN(1 - RANDOM()) / ST_Area(part.geom) + i * 0
      LIMIT 1
    ) p
  `;
  if (points.length === 0) {
    throw new FireTestError(
      `No room for a fire at "${site.name ?? 'Unnamed site'}". ${
        fire.place === 'near'
          ? 'The site has no alert radius, so pick "Inside the site".'
          : 'The site has no usable shape.'
      }`,
    );
  }
  return points;
}

/** Saves the fires as GeoEvent rows. Pass `runId` to add to an earlier test. */
export async function createFires(
  prisma: PrismaClient,
  input: {
    userIds: string[];
    siteIds: string[];
    fire: FireInput;
    runId?: string;
  },
): Promise<string> {
  const {fire} = input;
  let {userIds, siteIds} = input;
  if (input.runId) {
    const events = await getEvents(prisma, input.runId);
    if (events.length === 0) throw new FireTestError('This test is gone.');
    userIds = testUserIds(events);
    const known = new Set(events.map(testSiteId));
    siteIds = siteIds.filter(id => known.has(id));
  }
  if (siteIds.length === 0) throw new FireTestError('Pick at least one site.');
  if (fire.place === 'point' && siteIds.length > 1) {
    throw new FireTestError('Pick one site when you enter a location.');
  }
  if (siteIds.length * fire.count > MAX_FIRES) {
    throw new FireTestError(`A test can add up to ${MAX_FIRES} fires.`);
  }

  const [sites, providers] = await Promise.all([
    prisma.site.findMany({
      where: {id: {in: siteIds}, ...sitesOf(userIds)},
      select: {id: true, name: true, slices: true},
    }),
    prisma.geoEventProvider.findMany({
      where: {clientId: fire.source},
      orderBy: {isActive: 'desc'},
      select: {id: true, config: true},
    }),
  ]);
  if (sites.length !== siteIds.length) {
    throw new FireTestError('A picked site does not belong to a picked user.');
  }

  const runId = input.runId ?? randomUUID();
  const eventDate = new Date(Date.now() - fire.minutesAgo * 60 * 1000);
  const byProvider = new Map<string, GeoEventInterface[]>();

  for (const site of sites) {
    // Each provider row covers one region ("slice") of the world.
    const slices = (site.slices ?? []) as string[];
    const provider = providers.find(p =>
      slices.includes(String((p.config as Prisma.JsonObject).slice)),
    );
    if (!provider) {
      throw new FireTestError(
        `No ${fire.source} provider covers the region of "${
          site.name ?? 'Unnamed site'
        }".`,
      );
    }
    const events = byProvider.get(provider.id) ?? [];
    byProvider.set(provider.id, events);

    for (const {latitude, longitude} of await pickPoints(prisma, site, fire)) {
      const [date = '', time = ''] = eventDate.toISOString().split('T');
      events.push({
        type: 'fire',
        latitude,
        longitude,
        eventDate,
        confidence: fire.confidence as GeoEventInterface['confidence'],
        geoEventProviderClientId: fire.source as GeoEventProviderClientId,
        geoEventProviderId: provider.id,
        slice: String((provider.config as Prisma.JsonObject).slice),
        data: {
          latitude: String(latitude),
          longitude: String(longitude),
          acq_date: date,
          acq_time: Number(time.slice(0, 5).replace(':', '')),
          confidence: fire.confidence,
          satellite: 'TEST',
          [TEST_RUN_KEY]: runId,
          testSiteId: site.id,
          testUserIds: userIds,
          testCreatedAt: new Date().toISOString(),
        },
      });
    }
  }

  const processor = new EventProcessor();
  await processor.initialize();
  const service = new GeoEventService(
    new GeoEventRepository(prisma),
    processor,
    new BatchProcessor(),
  );
  let created = 0;
  for (const [providerId, events] of Array.from(byProvider)) {
    created += (await service.deduplicateAndSave(events, providerId)).created;
  }
  if (created === 0) {
    throw new FireTestError('This exact fire exists already.');
  }
  return runId;
}

// ---------------------------------------------------------------------------
// Read a test

const getEvents = (prisma: PrismaClient, runId: string) =>
  prisma.geoEvent.findMany({
    where: inTest(runId),
    orderBy: {eventDate: 'asc'},
    select: {
      id: true,
      latitude: true,
      longitude: true,
      eventDate: true,
      isProcessed: true,
      geoEventProviderId: true,
      geoEventProviderClientId: true,
      slice: true,
      data: true,
    },
  });

type Event = Awaited<ReturnType<typeof getEvents>>[number];
const testData = (e: Event) => e.data as Prisma.JsonObject;
const testSiteId = (e: Event) => String(testData(e).testSiteId);
const testUserIds = (events: Event[]) =>
  events[0] ? (testData(events[0]).testUserIds as string[]) : [];

const getAlerts = (prisma: PrismaClient, runId: string) =>
  prisma.siteAlert.findMany({
    where: inTest(runId),
    orderBy: {eventDate: 'asc'},
    include: {site: true},
  });

/** Only incidents that this test started. A test alert can also join a real one. */
const getOwnIncidents = (prisma: PrismaClient, runId: string) =>
  prisma.siteIncident.findMany({
    where: {startSiteAlert: inTest(runId)},
    orderBy: {startedAt: 'asc'},
    include: {
      site: {select: {id: true, name: true}},
      _count: {select: {siteAlerts: true, parentIncidents: true}},
    },
  });

const getMessages = (prisma: PrismaClient, runId: string) =>
  prisma.notification.findMany({
    where: {siteAlert: inTest(runId)},
    orderBy: [{createdAt: 'asc'}, {id: 'asc'}],
    include: {siteAlert: {include: {site: true}}},
  });

type Message = Awaited<ReturnType<typeof getMessages>>[number];

/** SMS and WhatsApp can be switched off. The sender then leaves them waiting. */
const isOff = (method: string) =>
  (method === 'sms' && env.ALERT_SMS_DISABLED) ||
  (method === 'whatsapp' && env.ALERT_WHATSAPP_DISABLED);

/** Why a message on this channel cannot arrive, or null. */
function channelProblem(method: string): string | null {
  if (isOff(method)) return 'Switched off on this server';
  const ready: Record<string, unknown> = {
    email: env.SMTP_URL,
    sms: env.TWILIO_ACCOUNT_SID && env.TWILIO_PHONE_NUMBER,
    whatsapp: getWhatsAppProvider().isConfigured(),
    device: env.FIREBASE_PROJECT_ID ?? env.ONESIGNAL_APP_ID,
    webhook: true,
  };
  return ready[method] ? null : 'Not set up on this server';
}

const isWaiting = (n: Message) => !n.isDelivered && !n.isSkipped;
const isSendable = (n: Message) => isWaiting(n) && !isOff(n.alertMethod);

/** The text the sender would use. */
function preview(n: Message) {
  const {siteAlert, alertMethod} = n;
  const meta = n.metadata as unknown as IncidentNotificationMetadata | null;
  const text = meta?.incidentId
    ? new SendIncidentNotifications().constructMessage(
        meta,
        siteAlert,
        siteAlert.site.name || 'Unnamed Site',
        meta.incidentId,
        alertMethod,
      )
    : buildAlertText(siteAlert);
  const {subject, message} = labelTestMessage(siteAlert, alertMethod, {
    subject: text.subject,
    message: text.message,
  });
  return {
    subject,
    // Emails are HTML. The page shows plain text.
    message: message
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim(),
  };
}

const KIND: Record<NotificationStatus, string> = {
  START_SCHEDULED: 'Fire started',
  START_SENT: 'Fire started',
  END_SCHEDULED: 'Fire ended',
  END_SENT: 'Fire ended',
  MERGE_START_SCHEDULED: 'Fires merged',
  MERGE_START_SENT: 'Fires merged',
  MERGE_END_SCHEDULED: 'Merged fire ended',
  MERGE_END_SENT: 'Merged fire ended',
};

async function loadRun(prisma: PrismaClient, runId: string) {
  const [events, alerts, incidents, messages] = await Promise.all([
    getEvents(prisma, runId),
    getAlerts(prisma, runId),
    getOwnIncidents(prisma, runId),
    getMessages(prisma, runId),
  ]);
  const now = Date.now();
  const age = (d: Date) => now - d.getTime();
  const newEvents = events.filter(e => !e.isProcessed);
  const unlinked = alerts.filter(
    a => !a.siteIncidentId && !a.isProcessed && age(a.eventDate) <= LINK_WINDOW,
  );
  const newAlerts = alerts.filter(
    a => !a.isProcessed && age(a.eventDate) <= NOTIFY_WINDOW,
  );
  const newIncidents = incidents.filter(i => !i.isProcessed);
  const active = incidents.filter(i => i.isActive);
  return {
    events,
    alerts,
    incidents,
    messages,
    todo: {newEvents, unlinked, newAlerts, newIncidents, active},
  };
}

export const STEPS = [
  'geo-event-fetcher',
  'site-incident-manager',
  'notification-creator',
  'notification-sender',
] as const;
export type StepId = (typeof STEPS)[number];

const pendingCounts = ({
  todo,
  messages,
}: Awaited<ReturnType<typeof loadRun>>): Record<StepId, number> => ({
  'geo-event-fetcher': todo.newEvents.length,
  'site-incident-manager': todo.unlinked.length,
  'notification-creator': todo.newAlerts.length + todo.newIncidents.length,
  'notification-sender': messages.filter(isSendable).length,
});

/**
 * Why people get no message. Users without a working alert method are named
 * from the start, the rest only once notification-creator made nothing.
 */
function noMessageReasons(run: LoadedRun, users: People['users']): string[] {
  const reasons = users
    .filter(u => u.problem)
    .map(u => `${u.email} has ${u.problem ?? ''}.`);
  const pending = pendingCounts(run);
  const creatorRan = STEPS.slice(0, 3).every(s => pending[s] === 0);
  if (run.messages.length > 0 || !creatorRan) return reasons;

  if (run.alerts.length === 0) {
    return [
      ...reasons,
      'No fire made an alert. The fires are outside the site, or its alerts are off or paused.',
    ];
  }
  const usable = users.flatMap(u => u.methods.filter(m => m.usable));
  if (usable.length === 0) return reasons;

  if (run.incidents.some(i => i.reviewStatus === 'STOP_ALERTS')) {
    reasons.push('Someone stopped the alerts of this incident.');
  } else if (
    run.incidents.length === 0 &&
    !usable.some(m => isSiteAlertMethod(m.method))
  ) {
    reasons.push(
      'This test started no incident: its fires joined one that was already open, or are over 3 hours old. Email, SMS and WhatsApp are only sent when an incident starts or ends.',
    );
  } else {
    reasons.push(
      'The alerts were already handled, maybe before an alert method was on, and are not handled twice. End the fire, then make a new test.',
    );
  }
  return reasons;
}

/** Everything the test page shows. Null when there is no such test. */
export async function getRun(prisma: PrismaClient, runId: string) {
  const run = await loadRun(prisma, runId);
  const {events, alerts, incidents, messages, todo} = run;
  if (events.length === 0) return null;

  const [people, sites, sources] = await Promise.all([
    getPeople(prisma, testUserIds(events)),
    prisma.site.findMany({
      where: {id: {in: Array.from(new Set(events.map(testSiteId)))}},
      orderBy: {name: 'asc'},
      select: {id: true, name: true},
    }),
    getSources(prisma),
  ]);
  const siteName = new Map(sites.map(s => [s.id, s.name]));
  const pointKey = (p: Point & {eventDate: Date}) =>
    `${p.latitude},${p.longitude},${p.eventDate.getTime()}`;
  const alertByPoint = new Map(alerts.map(a => [pointKey(a), a]));

  return {
    id: runId,
    databaseHost: databaseHost(),
    users: people.users,
    sites,
    sources,
    pending: pendingCounts(run),
    noMessageReasons: noMessageReasons(run, people.users),
    activeIncidents: todo.active.length,
    fires: events.map(e => {
      const alert = alertByPoint.get(pointKey(e));
      return {
        id: e.id,
        siteId: testSiteId(e),
        siteName: siteName.get(testSiteId(e)) ?? null,
        source: e.geoEventProviderClientId,
        latitude: e.latitude,
        longitude: e.longitude,
        eventDate: e.eventDate.toISOString(),
        checked: e.isProcessed,
        alertId: alert?.id ?? null,
        incidentId: alert?.siteIncidentId ?? null,
      };
    }),
    incidents: incidents.map(i => ({
      id: i.id,
      siteId: i.site.id,
      siteName: i.site.name,
      active: i.isActive,
      merged: i._count.parentIncidents > 0,
      alerts: i._count.siteAlerts,
    })),
    messages: messages.map(n => ({
      id: n.id,
      method: n.alertMethod,
      destination: maskDestination(n.alertMethod, n.destination),
      kind: n.notificationStatus ? KIND[n.notificationStatus] : 'Fire alert',
      problem: isWaiting(n) ? channelProblem(n.alertMethod) : null,
      sendable: isSendable(n),
      status: n.isDelivered
        ? ('delivered' as const)
        : n.isSkipped
        ? ('notSent' as const)
        : ('waiting' as const),
      ...preview(n),
    })),
  };
}

export type Run = NonNullable<Awaited<ReturnType<typeof getRun>>>;

/** The latest tests. db-cleanup removes old fires, and the test with them. */
export async function getRuns(prisma: PrismaClient) {
  const rows = await prisma.$queryRaw<
    Array<{id: string; createdAt: string; fires: number; sites: string | null}>
  >`
    SELECT
      e.data->>'testRunId' AS id,
      MIN(e.data->>'testCreatedAt') AS "createdAt",
      COUNT(*)::int AS fires,
      STRING_AGG(DISTINCT COALESCE(s.name, 'Unnamed site'), ', ') AS sites
    FROM "GeoEvent" e
    LEFT JOIN "Site" s ON s.id = e.data->>'testSiteId'
    WHERE e.data->>'testRunId' IS NOT NULL
    GROUP BY 1
    ORDER BY 2 DESC
    LIMIT 20
  `;
  return rows;
}

// ---------------------------------------------------------------------------
// Run the steps

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const incidentService = (prisma: PrismaClient) => {
  const repository = new SiteIncidentRepository(prisma);
  const resolver = new IncidentResolver(repository);
  return {
    resolver,
    service: new SiteIncidentService(
      repository,
      resolver,
      env.INCIDENT_RESOLUTION_HOURS,
    ),
  };
};

type LoadedRun = Awaited<ReturnType<typeof loadRun>>;

/** Second half of geo-event-fetcher: match the fires with their sites. */
async function createAlerts(
  prisma: PrismaClient,
  runId: string,
  run: LoadedRun,
) {
  const groups = new Map<string, Event[]>();
  for (const e of run.todo.newEvents) {
    const key = [e.geoEventProviderId, e.slice, testSiteId(e)].join('|');
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const repository = new SiteAlertRepository(prisma);
  let created = 0;
  for (const events of Array.from(groups.values())) {
    const first = events[0];
    created += await repository.createAlertsForPolar(
      events.map(e => e.id),
      first.geoEventProviderId,
      first.geoEventProviderClientId,
      first.slice,
      [testSiteId(first)],
    );
  }
  // SiteAlert.data is public, so do not keep the picked users in it.
  await prisma.$executeRaw`
    UPDATE "SiteAlert" SET data = data - 'testUserIds'
    WHERE data->>'testRunId' = ${runId}`;

  // The repository logs a database error and returns 0, so check the rows.
  const left = await prisma.geoEvent.count({
    where: {...inTest(runId), isProcessed: false},
  });
  if (left > 0) {
    throw new FireTestError(
      `${plural(left, 'fire')} could not be checked. See the server log.`,
    );
  }
  return `${plural(created, 'alert')} created from ${plural(
    run.todo.newEvents.length,
    'fire',
  )}.`;
}

async function linkAlerts(prisma: PrismaClient, run: LoadedRun) {
  const {service} = incidentService(prisma);
  let started = 0;
  for (const alert of run.todo.unlinked) {
    const {action} = await service.processNewSiteAlert(alert);
    if (action === 'created') started++;
  }
  return `${plural(started, 'incident')} started, ${plural(
    run.todo.unlinked.length - started,
    'alert',
  )} joined an incident.`;
}

async function queueMessages(run: LoadedRun) {
  const userIds = testUserIds(run.events);
  const [perAlert, perIncident] = await Promise.all([
    createNotifications({ids: run.todo.newAlerts.map(a => a.id), userIds}),
    CreateIncidentNotifications.run({
      ids: run.todo.newIncidents.map(i => i.id),
      userIds,
    }),
  ]);
  const total = perAlert + perIncident.totalNotificationsCreated;
  return total === 0
    ? 'Step done, but no message was created.'
    : `${plural(total, 'message')} created. Nothing is sent yet.`;
}

export async function runStep(
  prisma: PrismaClient,
  runId: string,
  step: Exclude<StepId, 'notification-sender'>,
): Promise<string> {
  const run = await loadRun(prisma, runId);
  const pending = pendingCounts(run);
  const earlier = STEPS.slice(0, STEPS.indexOf(step)).find(s => pending[s] > 0);
  if (earlier) throw new FireTestError(`Run ${earlier} first.`);
  if (pending[step] === 0) throw new FireTestError('Nothing to do here.');

  switch (step) {
    case 'geo-event-fetcher':
      return createAlerts(prisma, runId, run);
    case 'site-incident-manager':
      return linkAlerts(prisma, run);
    case 'notification-creator':
      return queueMessages(run);
  }
}

/** Ends the incidents of this test now, instead of after the quiet hours. */
export async function endFires(
  prisma: PrismaClient,
  runId: string,
): Promise<string> {
  const run = await loadRun(prisma, runId);
  const pending = pendingCounts(run);
  const open = STEPS.slice(0, 3).find(s => pending[s] > 0);
  if (open) throw new FireTestError(`Run ${open} first.`);
  if (run.todo.active.length === 0) {
    throw new FireTestError('This test has no open incident.');
  }
  const {resolver} = incidentService(prisma);
  const {resolvedCount} = await resolver.batchResolveIncidents(run.todo.active);
  return `${plural(
    resolvedCount,
    'incident',
  )} ended. Run notification-creator to make the end messages.`;
}

/**
 * Really sends messages. Only sends `messageIds`, the ones the admin saw and
 * confirmed, and only when they belong to this test.
 */
export async function sendMessages(
  prisma: PrismaClient,
  runId: string,
  messageIds: string[],
  req: NextApiRequest,
): Promise<string> {
  const confirmed = new Set(messageIds);
  const ids = (await getMessages(prisma, runId))
    .filter(n => isSendable(n) && confirmed.has(n.id))
    .map(n => n.id);
  if (ids.length === 0) throw new FireTestError('No message is waiting.');

  const [perAlert, perIncident] = await Promise.all([
    sendNotifications({req}, ids),
    SendIncidentNotifications.run(req, ids),
  ]);
  return `${perAlert + perIncident} of ${plural(ids.length, 'message')} sent.`;
}
