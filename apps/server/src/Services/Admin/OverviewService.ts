import {type PrismaClient} from '@prisma/client';
import {ProviderHealthRepository} from './ProviderHealthRepository';
import {
  ProviderHealthService,
  type ProviderHealth,
} from './ProviderHealthService';
import {channelName} from '../../Components/admin/format';
import {fillDays, hoursAgo, rangeStart} from './range';

// Work that is older than this and still waiting means a cron step is stuck.
const STUCK_AFTER_HOURS = 1;

export type StageState = 'ok' | 'warn' | 'bad';

export interface Stage {
  key: 'data' | 'alerts' | 'incidents' | 'messages';
  label: string;
  href: string;
  state: StageState;
  value: number;
  unit: string;
  note: string;
}

export interface Issue {
  state: Exclude<StageState, 'ok'>;
  text: string;
  href: string;
}

// Fewer unsent messages than this can be a few switched-off alert methods.
const DEAD_CHANNEL_MIN = 5;
// Provider names listed in one issue before "and N more".
const NAMES_SHOWN = 3;

function providerIssue(
  providers: ProviderHealth[],
  status: 'down' | 'late',
): Issue[] {
  if (!providers.length) return [];
  const names = providers.map(p => p.name ?? p.clientId);
  const more = names.length - NAMES_SHOWN;
  return [
    {
      state: status === 'down' ? 'bad' : 'warn',
      text: `${plural(names.length, 'provider')} ${status}: ${names
        .slice(0, NAMES_SHOWN)
        .join(', ')}${more > 0 ? ` and ${more} more` : ''}.`,
      href: '/admin/providers',
    },
  ];
}

const plural = (n: number, word: string) =>
  `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** Health of each pipeline step, from fire data in to messages out. */
export async function getOverview(prisma: PrismaClient) {
  const day = hoursAgo(24);
  const stuck = hoursAgo(STUCK_AFTER_HOURS);
  const since = rangeStart(14);

  // Only look at the last 7 days for stuck work, so old rows that will never
  // be sent do not raise an alarm forever.
  const week = hoursAgo(24 * 7);

  const [
    report,
    alerts24h,
    stuckAlerts,
    active,
    started24h,
    messages,
    daily,
    deadChannels,
  ] = await Promise.all([
    new ProviderHealthService(new ProviderHealthRepository(prisma)).getReport(),
    prisma.siteAlert.count({
      where: {eventDate: {gte: day}, deletedAt: null},
    }),
    prisma.siteAlert.count({
      where: {
        isProcessed: false,
        deletedAt: null,
        eventDate: {gte: week, lt: stuck},
      },
    }),
    prisma.siteIncident.count({where: {isActive: true}}),
    prisma.siteIncident.count({where: {startedAt: {gte: day}}}),
    prisma.$queryRaw<{delivered: bigint; failed: bigint; stuck: bigint}[]>`
        SELECT
          COUNT(*) FILTER (WHERE "isDelivered" AND "createdAt" >= ${day}) AS "delivered",
          COUNT(*) FILTER (WHERE "isSkipped" AND "createdAt" >= ${day}) AS "failed",
          COUNT(*) FILTER (WHERE NOT "isDelivered" AND NOT "isSkipped" AND "createdAt" < ${stuck}) AS "stuck"
        FROM "Notification"
        WHERE "createdAt" >= ${week}
      `,
    prisma.$queryRaw<{day: Date; series: number; count: bigint}[]>`
        SELECT date_trunc('day', "eventDate") AS "day", 0 AS "series", COUNT(*) AS "count"
        FROM "SiteAlert"
        WHERE "eventDate" >= ${since} AND "deletedAt" IS NULL
        GROUP BY 1
      `,
    // Channels where nothing at all got through in the last 24 h.
    prisma.$queryRaw<{channel: string; notSent: bigint}[]>`
        SELECT "alertMethod" AS "channel", COUNT(*) AS "notSent"
        FROM "Notification"
        WHERE "createdAt" >= ${day}
        GROUP BY 1
        HAVING COUNT(*) FILTER (WHERE "isDelivered") = 0
          AND COUNT(*) FILTER (WHERE "isSkipped") >= ${DEAD_CHANNEL_MIN}
      `,
  ]);

  const activeProviders = report.providers.filter(p => p.isActive);
  const down = activeProviders.filter(p => p.status === 'down');
  const late = activeProviders.filter(p => p.status === 'late');
  const onTime = activeProviders.length - down.length - late.length;

  const delivered = Number(messages[0]?.delivered ?? 0);
  const notSent = Number(messages[0]?.failed ?? 0);
  const stuckMessages = Number(messages[0]?.stuck ?? 0);

  const stages: Stage[] = [
    {
      key: 'data',
      label: 'Fire data',
      href: '/admin/providers',
      state: down.length ? 'bad' : late.length ? 'warn' : 'ok',
      value: onTime,
      unit: `of ${activeProviders.length} providers on time`,
      note: `${report.providers.length - activeProviders.length} switched off`,
    },
    {
      key: 'alerts',
      label: 'Site alerts',
      href: '/admin/alerts',
      state: stuckAlerts ? 'warn' : 'ok',
      value: alerts24h,
      unit: 'in the last 24 h',
      note: `${plural(stuckAlerts, 'alert')} waiting over 1 h`,
    },
    {
      key: 'incidents',
      label: 'Incidents',
      href: '/admin/incidents',
      state: 'ok',
      value: active,
      unit: 'active now',
      note: `${started24h.toLocaleString('en-US')} started in the last 24 h`,
    },
    {
      key: 'messages',
      label: 'Messages',
      href: '/admin/notifications',
      state: stuckMessages
        ? 'bad'
        : deadChannels.length || notSent > delivered
        ? 'warn'
        : 'ok',
      value: delivered,
      unit: 'delivered in the last 24 h',
      note: `${notSent.toLocaleString('en-US')} not sent`,
    },
  ];

  const issues: Issue[] = [
    ...deadChannels.map(c => ({
      state: 'warn' as const,
      text: `${channelName(c.channel)}: none of ${
        c.notSent
      } messages were sent in the last 24 h.`,
      href: '/admin/notifications',
    })),
    ...providerIssue(down, 'down'),
    ...providerIssue(late, 'late'),
    ...(stuckAlerts
      ? [
          {
            state: 'warn' as const,
            text: `${plural(
              stuckAlerts,
              'site alert',
            )} not processed for over 1 h. Check the incident manager job.`,
            href: '/admin/alerts',
          },
        ]
      : []),
    ...(stuckMessages
      ? [
          {
            state: 'bad' as const,
            text: `${plural(
              stuckMessages,
              'message',
            )} waiting for over 1 h. Check the notification sender job.`,
            href: '/admin/notifications',
          },
        ]
      : []),
    ...(notSent > delivered
      ? [
          {
            state: 'warn' as const,
            text: `More messages were not sent (${notSent}) than delivered (${delivered}) in the last 24 h.`,
            href: '/admin/notifications',
          },
        ]
      : []),
  ];

  return {
    generatedAt: report.generatedAt,
    stages,
    issues,
    alertsByDay: fillDays(14, 1, daily),
  };
}

export type Overview = Awaited<ReturnType<typeof getOverview>>;
