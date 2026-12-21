import type {PrismaClient} from '@prisma/client';

export type ProviderStatus = 'ok' | 'late' | 'down' | 'inactive';

export interface ProviderHealth {
  id: string;
  name: string | null;
  clientId: string;
  type: string;
  isActive: boolean;
  fetchFrequencyMin: number | null;
  lastRun: string | null;
  minutesSinceLastRun: number | null;
  status: ProviderStatus;
  events24h: number;
  events7d: number;
  unprocessed: number;
  lastEventDate: string | null;
}

export interface ProviderHealthReport {
  generatedAt: string;
  providers: ProviderHealth[];
}

// A provider is "late" once it missed one full fetch cycle, and "down" once
// it missed DOWN_AFTER_CYCLES cycles (or never ran).
const DOWN_AFTER_CYCLES = 3;
const GRACE_MIN = 5;

export function getProviderStatus(
  isActive: boolean,
  fetchFrequencyMin: number | null,
  minutesSinceLastRun: number | null,
): ProviderStatus {
  if (!isActive) return 'inactive';
  if (minutesSinceLastRun === null) return 'down';
  if (!fetchFrequencyMin) return 'ok';
  const missed = (minutesSinceLastRun - GRACE_MIN) / fetchFrequencyMin;
  if (missed >= DOWN_AFTER_CYCLES) return 'down';
  if (missed >= 2) return 'late'; // 1 cycle is normal wait, 2 means one was missed
  return 'ok';
}

type CountRow = {
  providerId: string;
  events24h: bigint;
  events7d: bigint;
  unprocessed: bigint;
  lastEventDate: Date | null;
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/**
 * Read-only health report for every GeoEventProvider.
 * Timestamps in GeoEvent are stored as UTC without time zone, so all
 * comparisons use (now() AT TIME ZONE 'UTC'), like the fetcher cron does.
 */
export async function getProviderHealthReport(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<ProviderHealthReport> {
  const [providers, counts] = await Promise.all([
    prisma.geoEventProvider.findMany({
      select: {
        id: true,
        name: true,
        clientId: true,
        type: true,
        isActive: true,
        fetchFrequency: true,
        lastRun: true,
      },
    }),
    prisma.$queryRaw<CountRow[]>`
      SELECT
        "geoEventProviderId" AS "providerId",
        COUNT(*) FILTER (WHERE "eventDate" >= (now() AT TIME ZONE 'UTC') - INTERVAL '24 hours') AS "events24h",
        COUNT(*) FILTER (WHERE "eventDate" >= (now() AT TIME ZONE 'UTC') - INTERVAL '7 days') AS "events7d",
        COUNT(*) FILTER (WHERE "isProcessed" = false) AS "unprocessed",
        MAX("eventDate") AS "lastEventDate"
      FROM "GeoEvent"
      GROUP BY "geoEventProviderId"
    `,
  ]);

  const countsById = new Map(counts.map(r => [r.providerId, r]));

  const rows: ProviderHealth[] = providers.map(p => {
    const c = countsById.get(p.id);
    const minutesSinceLastRun = p.lastRun
      ? Math.max(0, Math.round((now.getTime() - p.lastRun.getTime()) / 60000))
      : null;
    return {
      id: p.id,
      name: p.name,
      clientId: p.clientId,
      type: p.type,
      isActive: p.isActive,
      fetchFrequencyMin: p.fetchFrequency,
      lastRun: iso(p.lastRun),
      minutesSinceLastRun,
      status: getProviderStatus(
        p.isActive,
        p.fetchFrequency,
        minutesSinceLastRun,
      ),
      events24h: Number(c?.events24h ?? 0),
      events7d: Number(c?.events7d ?? 0),
      unprocessed: Number(c?.unprocessed ?? 0),
      lastEventDate: iso(c?.lastEventDate ?? null),
    };
  });

  const order: Record<ProviderStatus, number> = {
    down: 0,
    late: 1,
    ok: 2,
    inactive: 3,
  };
  rows.sort(
    (a, b) =>
      order[a.status] - order[b.status] ||
      (a.name ?? a.clientId).localeCompare(b.name ?? b.clientId),
  );

  return {generatedAt: now.toISOString(), providers: rows};
}
