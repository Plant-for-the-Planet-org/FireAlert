import {type PrismaClient} from '@prisma/client';
import {affectedSiteSelect, toAffectedSite} from './affected';
import {paginate} from './paging';
import {rangeStart} from './range';
import {getSiteShapes} from './SiteShapeService';

/** Site alerts in a time range: totals, plus one page of the newest ones. */
export async function getAlertStats(
  prisma: PrismaClient,
  days: number,
  page: number,
) {
  const where = {deletedAt: null, eventDate: {gte: rangeStart(days)}};
  const [total, waiting, high, inIncident] = await Promise.all([
    prisma.siteAlert.count({where}),
    prisma.siteAlert.count({where: {...where, isProcessed: false}}),
    prisma.siteAlert.count({where: {...where, confidence: 'high'}}),
    prisma.siteAlert.count({where: {...where, siteIncidentId: {not: null}}}),
  ]);
  const paging = paginate(page, total);
  const alerts = await prisma.siteAlert.findMany({
    where,
    // The id keeps the order stable between pages when times are equal.
    orderBy: [{eventDate: 'desc'}, {id: 'desc'}],
    skip: paging.skip,
    take: paging.take,
    select: {
      id: true,
      eventDate: true,
      detectedBy: true,
      confidence: true,
      isProcessed: true,
      siteIncidentId: true,
      latitude: true,
      longitude: true,
      site: {select: affectedSiteSelect},
    },
  });

  const shapes = await getSiteShapes(
    prisma,
    alerts.map(a => a.site.id),
  );

  return {
    total,
    waiting,
    high,
    inIncident,
    paging,
    shapes,
    alerts: alerts.map(({site, eventDate, ...a}) => ({
      ...a,
      eventDate: eventDate.toISOString(),
      site: toAffectedSite(site),
    })),
  };
}

export type AlertStats = Awaited<ReturnType<typeof getAlertStats>>;
