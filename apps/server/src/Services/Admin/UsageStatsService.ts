import {type PrismaClient} from '@prisma/client';
import {fillDays, rangeStart} from './range';

/** Who uses FireAlert: accounts, monitored sites and alert methods. */
export async function getUsageStats(prisma: PrismaClient, days: number) {
  const since = rangeStart(days);
  const liveSite = {deletedAt: null};
  const [
    users,
    newUsers,
    sites,
    monitored,
    paused,
    area,
    origins,
    signups,
    methods,
  ] = await Promise.all([
    prisma.user.count({where: {deletedAt: null}}),
    prisma.user.count({where: {deletedAt: null, signupDate: {gte: since}}}),
    prisma.site.count({where: liveSite}),
    prisma.site.count({where: {...liveSite, isMonitored: true}}),
    prisma.site.count({
      where: {...liveSite, stopAlertUntil: {gt: new Date()}},
    }),
    prisma.site.aggregate({
      where: {...liveSite, isMonitored: true},
      _sum: {detectionArea: true},
    }),
    prisma.site.groupBy({
      by: ['origin'],
      where: liveSite,
      _count: {_all: true},
    }),
    prisma.$queryRaw<{day: Date; count: bigint}[]>`
        SELECT date_trunc('day', "signupDate") AS "day", COUNT(*) AS "count"
        FROM "User"
        WHERE "signupDate" >= ${since} AND "deletedAt" IS NULL
        GROUP BY 1
      `,
    prisma.$queryRaw<{method: string; users: bigint; active: bigint}[]>`
        SELECT "method",
          COUNT(DISTINCT "userId") AS "users",
          COUNT(DISTINCT "userId") FILTER (WHERE "isVerified" AND "isEnabled") AS "active"
        FROM "AlertMethod"
        WHERE "deletedAt" IS NULL
        GROUP BY 1
        ORDER BY 2 DESC
      `,
  ]);

  return {
    users,
    newUsers,
    sites,
    monitored,
    paused,
    monitoredAreaKm2: Math.round((area._sum.detectionArea ?? 0) / 1_000_000),
    origins: origins
      .map(o => ({origin: o.origin, count: o._count._all}))
      .sort((a, b) => b.count - a.count),
    signupsByDay: fillDays(
      days,
      1,
      signups.map(s => ({...s, series: 0})),
    ),
    methods: methods.map(m => ({
      method: m.method,
      users: Number(m.users),
      active: Number(m.active),
    })),
  };
}

export type UsageStats = Awaited<ReturnType<typeof getUsageStats>>;
