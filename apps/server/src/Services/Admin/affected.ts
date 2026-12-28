import {type Prisma} from '@prisma/client';

/** The site, and its owner, that an alert or incident affects. */
export const affectedSiteSelect = {
  id: true,
  name: true,
  type: true,
  origin: true,
  isMonitored: true,
  user: {select: {id: true, name: true, email: true, plan: true}},
} satisfies Prisma.SiteSelect;

type Row = Prisma.SiteGetPayload<{select: typeof affectedSiteSelect}>;

export const toAffectedSite = ({isMonitored, user, ...site}: Row) => ({
  ...site,
  monitored: isMonitored,
  owner: user,
});

export type AffectedSite = ReturnType<typeof toAffectedSite>;
