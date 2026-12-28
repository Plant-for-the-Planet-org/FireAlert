import {type Prisma, type PrismaClient} from '@prisma/client';
import {PAGE_SIZE, paginate} from './paging';
import {getSiteShapes} from './SiteShapeService';

// Support lookup of one user or site. It shows personal data, so only call it
// from pages that passed requireAdmin.

const RESULT_LIMIT = PAGE_SIZE;
// Most sites and fires of one user that are sent to the map.
const MAP_SITE_LIMIT = 200;
const MAP_FIRE_LIMIT = 500;
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export async function search(prisma: PrismaClient, query: string) {
  const contains = {contains: query, mode: 'insensitive' as const};
  const [users, sites] = await Promise.all([
    prisma.user.findMany({
      where: {
        OR: [
          {id: query},
          {email: contains},
          {name: contains},
          {alertMethods: {some: {destination: contains}}},
        ],
      },
      take: RESULT_LIMIT,
      orderBy: {email: 'asc'},
      select: {
        id: true,
        name: true,
        email: true,
        deletedAt: true,
        _count: {select: {sites: {where: {deletedAt: null}}}},
      },
    }),
    prisma.site.findMany({
      where: {OR: [{id: query}, {remoteId: query}, {name: contains}]},
      take: RESULT_LIMIT,
      orderBy: {name: 'asc'},
      select: {
        id: true,
        name: true,
        deletedAt: true,
        isMonitored: true,
        user: {select: {email: true}},
      },
    }),
  ]);
  return {
    users: users.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      deleted: u.deletedAt !== null,
      sites: u._count.sites,
    })),
    sites: sites.map(s => ({
      id: s.id,
      name: s.name,
      owner: s.user?.email ?? null,
      deleted: s.deletedAt !== null,
      monitored: s.isMonitored,
    })),
  };
}

export type SearchResult = Awaited<ReturnType<typeof search>>;

/** Device tokens and webhook URLs can hold secrets, so only show a hint. */
export function maskDestination(method: string, destination: string): string {
  if (method === 'device') return `…${destination.slice(-6)}`;
  if (method === 'webhook') {
    try {
      return `${new URL(destination).host}/…`;
    } catch {
      return `${destination.slice(0, 12)}…`;
    }
  }
  return destination;
}

async function recentMessages(
  prisma: PrismaClient,
  where: Prisma.NotificationWhereInput,
) {
  const rows = await prisma.notification.findMany({
    where,
    orderBy: {createdAt: 'desc'},
    take: RESULT_LIMIT,
    select: {
      id: true,
      createdAt: true,
      sentAt: true,
      alertMethod: true,
      destination: true,
      isDelivered: true,
      isSkipped: true,
      siteAlert: {select: {site: {select: {id: true, name: true}}}},
    },
  });
  return rows.map(n => ({
    id: n.id,
    createdAt: n.createdAt.toISOString(),
    method: n.alertMethod,
    destination: maskDestination(n.alertMethod, n.destination),
    status: n.isDelivered
      ? ('delivered' as const)
      : n.isSkipped
      ? ('notSent' as const)
      : ('waiting' as const),
    siteId: n.siteAlert.site.id,
    siteName: n.siteAlert.site.name,
  }));
}

const methodSelect = {
  where: {deletedAt: null},
  orderBy: {method: 'asc'},
  select: {
    id: true,
    method: true,
    destination: true,
    deviceName: true,
    isVerified: true,
    isEnabled: true,
    failCount: true,
  },
} satisfies Prisma.User$alertMethodsArgs;

type Method = Prisma.AlertMethodGetPayload<{
  select: (typeof methodSelect)['select'];
}>;

const toMethod = (m: Method) => ({
  ...m,
  destination: maskDestination(m.method, m.destination),
});

export const isUsable = (m: Pick<Method, 'isVerified' | 'isEnabled'>) =>
  m.isVerified && m.isEnabled;

/** All sites of a user and their newest fires, for the map. */
async function getUserMap(prisma: PrismaClient, listed: string[], id: string) {
  const live = {userId: id, deletedAt: null};
  const fireWhere = {deletedAt: null, site: live};
  const [sites, siteTotal, fires, fireTotal] = await Promise.all([
    prisma.site.findMany({
      where: live,
      orderBy: [{name: 'asc'}, {id: 'asc'}],
      take: MAP_SITE_LIMIT,
      select: {id: true, name: true},
    }),
    prisma.site.count({where: live}),
    prisma.siteAlert.findMany({
      where: fireWhere,
      orderBy: [{eventDate: 'desc'}, {id: 'desc'}],
      take: MAP_FIRE_LIMIT,
      select: {
        id: true,
        eventDate: true,
        detectedBy: true,
        latitude: true,
        longitude: true,
        site: {select: {id: true, name: true}},
      },
    }),
    prisma.siteAlert.count({where: fireWhere}),
  ]);
  return {
    sites,
    siteTotal,
    fireTotal,
    fires: fires.map(f => ({...f, eventDate: f.eventDate.toISOString()})),
    // Sites in the list always get a border, also past the site limit.
    shapes: await getSiteShapes(prisma, [...sites.map(s => s.id), ...listed]),
  };
}

export async function getUserDetail(
  prisma: PrismaClient,
  id: string,
  sitesPage: number,
) {
  const liveSites = {userId: id, deletedAt: null};
  const [siteCount, monitoredCount] = await Promise.all([
    prisma.site.count({where: liveSites}),
    prisma.site.count({where: {...liveSites, isMonitored: true}}),
  ]);
  const sitesPaging = paginate(sitesPage, siteCount);
  const user = await prisma.user.findUnique({
    where: {id},
    select: {
      id: true,
      name: true,
      email: true,
      plan: true,
      roles: true,
      signupDate: true,
      lastLogin: true,
      deletedAt: true,
      alertMethods: methodSelect,
      sites: {
        where: {deletedAt: null},
        orderBy: [{name: 'asc'}, {id: 'asc'}],
        skip: sitesPaging.skip,
        take: sitesPaging.take,
        select: {
          id: true,
          name: true,
          isMonitored: true,
          stopAlertUntil: true,
        },
      },
    },
  });
  if (!user) return null;

  const [messages, map] = await Promise.all([
    recentMessages(prisma, {siteAlert: {site: {userId: id}}}),
    getUserMap(
      prisma,
      user.sites.map(s => s.id),
      id,
    ),
  ]);

  // Plain reasons why this person may not get alerts.
  const reasons: string[] = [];
  if (user.deletedAt) reasons.push('The account is deleted.');
  if (siteCount === 0) reasons.push('They have no sites of their own.');
  else if (monitoredCount === 0)
    reasons.push('Monitoring is off for all of their sites.');
  if (!user.alertMethods.some(isUsable))
    reasons.push('No alert method is both verified and switched on.');

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    plan: user.plan,
    role: user.roles,
    signupDate: user.signupDate.toISOString(),
    lastLogin: iso(user.lastLogin),
    deletedAt: iso(user.deletedAt),
    reasons,
    methods: user.alertMethods.map(toMethod),
    sitesPaging,
    sites: user.sites.map(s => ({
      ...s,
      stopAlertUntil: iso(s.stopAlertUntil),
    })),
    map,
    messages,
  };
}

export type UserDetail = NonNullable<Awaited<ReturnType<typeof getUserDetail>>>;

export async function getSiteDetail(prisma: PrismaClient, id: string) {
  const site = await prisma.site.findUnique({
    where: {id},
    select: {
      id: true,
      name: true,
      type: true,
      origin: true,
      isMonitored: true,
      stopAlertUntil: true,
      detectionArea: true,
      deletedAt: true,
      user: {
        select: {id: true, email: true, alertMethods: methodSelect},
      },
      alerts: {
        where: {deletedAt: null},
        orderBy: {eventDate: 'desc'},
        take: RESULT_LIMIT,
        select: {
          id: true,
          eventDate: true,
          detectedBy: true,
          confidence: true,
          distance: true,
          isProcessed: true,
          latitude: true,
          longitude: true,
        },
      },
    },
  });
  if (!site) return null;

  const [messages, shapes] = await Promise.all([
    recentMessages(prisma, {siteAlert: {siteId: id}}),
    getSiteShapes(prisma, [id]),
  ]);
  const paused = !!site.stopAlertUntil && site.stopAlertUntil > new Date();

  const reasons: string[] = [];
  if (site.deletedAt) reasons.push('The site is deleted.');
  if (!site.isMonitored) reasons.push('Monitoring is off for this site.');
  if (paused) reasons.push('Alerts are paused for this site.');
  if (!site.user) reasons.push('The site has no owner.');
  else if (!site.user.alertMethods.some(isUsable))
    reasons.push('The owner has no alert method that is verified and on.');

  return {
    id: site.id,
    name: site.name,
    type: site.type,
    origin: site.origin,
    monitored: site.isMonitored,
    stopAlertUntil: paused ? iso(site.stopAlertUntil) : null,
    areaKm2: (site.detectionArea ?? 0) / 1_000_000,
    owner: site.user ? {id: site.user.id, email: site.user.email} : null,
    reasons,
    alerts: site.alerts.map(a => ({
      ...a,
      eventDate: a.eventDate.toISOString(),
    })),
    shapes,
    messages,
  };
}

export type SiteDetail = NonNullable<Awaited<ReturnType<typeof getSiteDetail>>>;
