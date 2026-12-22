import {type PrismaClient} from '@prisma/client';
import {fillDays, rangeStart} from './range';

type Counts = {delivered: bigint; notSent: bigint; waiting: bigint};

/**
 * Message delivery by channel. The sender marks a message as skipped both when
 * the alert method is off and when sending fails, so both count as "not sent".
 */
export async function getNotificationStats(prisma: PrismaClient, days: number) {
  const since = rangeStart(days);
  const [byChannel, byDay, methods] = await Promise.all([
    prisma.$queryRaw<(Counts & {channel: string})[]>`
      SELECT "alertMethod" AS "channel",
        COUNT(*) FILTER (WHERE "isDelivered") AS "delivered",
        COUNT(*) FILTER (WHERE "isSkipped" AND NOT "isDelivered") AS "notSent",
        COUNT(*) FILTER (WHERE NOT "isDelivered" AND NOT "isSkipped") AS "waiting"
      FROM "Notification"
      WHERE "createdAt" >= ${since}
      GROUP BY 1
      ORDER BY COUNT(*) DESC
    `,
    prisma.$queryRaw<(Counts & {day: Date})[]>`
      SELECT date_trunc('day', "createdAt") AS "day",
        COUNT(*) FILTER (WHERE "isDelivered") AS "delivered",
        COUNT(*) FILTER (WHERE "isSkipped" AND NOT "isDelivered") AS "notSent",
        COUNT(*) FILTER (WHERE NOT "isDelivered" AND NOT "isSkipped") AS "waiting"
      FROM "Notification"
      WHERE "createdAt" >= ${since}
      GROUP BY 1
    `,
    prisma.$queryRaw<
      {method: string; total: bigint; failing: bigint; off: bigint}[]
    >`
      SELECT "method",
        COUNT(*) AS "total",
        COUNT(*) FILTER (WHERE "failCount" > 0) AS "failing",
        COUNT(*) FILTER (WHERE NOT "isEnabled") AS "off"
      FROM "AlertMethod"
      WHERE "deletedAt" IS NULL
      GROUP BY 1
      ORDER BY 2 DESC
    `,
  ]);

  return {
    channels: byChannel.map(c => ({
      channel: c.channel,
      delivered: Number(c.delivered),
      notSent: Number(c.notSent),
      waiting: Number(c.waiting),
    })),
    byDay: fillDays(
      days,
      3,
      byDay.flatMap(r =>
        [r.delivered, r.notSent, r.waiting].map((count, series) => ({
          day: r.day,
          series,
          count,
        })),
      ),
    ),
    methods: methods.map(m => ({
      method: m.method,
      total: Number(m.total),
      failing: Number(m.failing),
      off: Number(m.off),
    })),
  };
}

export type NotificationStats = Awaited<
  ReturnType<typeof getNotificationStats>
>;
