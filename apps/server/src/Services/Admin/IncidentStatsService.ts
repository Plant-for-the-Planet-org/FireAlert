import {type PrismaClient} from '@prisma/client';
import {affectedSiteSelect, toAffectedSite} from './affected';
import {paginate} from './paging';
import {fillDays, rangeStart} from './range';

export async function getIncidentStats(
  prisma: PrismaClient,
  days: number,
  page: number,
) {
  const since = rangeStart(days);
  const activeCount = await prisma.siteIncident.count({
    where: {isActive: true},
  });
  const paging = paginate(page, activeCount);
  const [started, stopped, duration, byDay, active] = await Promise.all([
    prisma.siteIncident.count({where: {startedAt: {gte: since}}}),
    prisma.siteIncident.count({
      where: {startedAt: {gte: since}, reviewStatus: 'STOP_ALERTS'},
    }),
    prisma.$queryRaw<{hours: number | null}[]>`
        SELECT (percentile_cont(0.5) WITHIN GROUP (
          ORDER BY EXTRACT(EPOCH FROM ("endedAt" - "startedAt")) / 3600
        ))::float AS "hours"
        FROM "SiteIncident"
        WHERE "startedAt" >= ${since} AND "endedAt" IS NOT NULL
      `,
    prisma.$queryRaw<{day: Date; count: bigint}[]>`
        SELECT date_trunc('day', "startedAt") AS "day", COUNT(*) AS "count"
        FROM "SiteIncident"
        WHERE "startedAt" >= ${since}
        GROUP BY 1
      `,
    prisma.siteIncident.findMany({
      where: {isActive: true},
      orderBy: [{startedAt: 'desc'}, {id: 'desc'}],
      skip: paging.skip,
      take: paging.take,
      select: {
        id: true,
        startedAt: true,
        reviewStatus: true,
        site: {select: affectedSiteSelect},
        latestSiteAlert: {select: {eventDate: true}},
        _count: {select: {siteAlerts: true}},
      },
    }),
  ]);

  return {
    activeCount,
    paging,
    started,
    stopped,
    medianHours: duration[0]?.hours ?? null,
    byDay: fillDays(
      days,
      1,
      byDay.map(r => ({...r, series: 0})),
    ),
    active: active.map(i => ({
      id: i.id,
      site: toAffectedSite(i.site),
      startedAt: i.startedAt.toISOString(),
      lastAlertAt: i.latestSiteAlert.eventDate.toISOString(),
      alerts: i._count.siteAlerts,
      reviewStatus: i.reviewStatus,
    })),
  };
}

export type IncidentStats = Awaited<ReturnType<typeof getIncidentStats>>;
