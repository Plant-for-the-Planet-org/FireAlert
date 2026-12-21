import {type ProviderHealthRepository} from './ProviderHealthRepository';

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

// Status is based on how many fetch cycles have passed since the last run.
// Waiting up to one cycle is normal (the next run is not due yet).
// LATE_AFTER_CYCLES = 2 means at least one scheduled run was missed.
// DOWN_AFTER_CYCLES = 3 means two or more runs were missed.
const LATE_AFTER_CYCLES = 2;
const DOWN_AFTER_CYCLES = 3;
// Slack for cron timing, so a run that is a few minutes behind is not "late".
const GRACE_MIN = 5;

export function getProviderStatus(
  isActive: boolean,
  fetchFrequencyMin: number | null,
  minutesSinceLastRun: number | null,
): ProviderStatus {
  if (!isActive) return 'inactive';
  if (minutesSinceLastRun === null) return 'down';
  if (!fetchFrequencyMin) return 'ok';
  const cyclesSinceLastRun =
    (minutesSinceLastRun - GRACE_MIN) / fetchFrequencyMin;
  if (cyclesSinceLastRun >= DOWN_AFTER_CYCLES) return 'down';
  if (cyclesSinceLastRun >= LATE_AFTER_CYCLES) return 'late';
  return 'ok';
}

const STATUS_ORDER: Record<ProviderStatus, number> = {
  down: 0,
  late: 1,
  ok: 2,
  inactive: 3,
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/**
 * Read-only health report for every GeoEventProvider, built only from
 * existing data (provider settings and GeoEvent rows).
 */
export class ProviderHealthService {
  constructor(private readonly repository: ProviderHealthRepository) {}

  async getReport(now: Date = new Date()): Promise<ProviderHealthReport> {
    const [providers, counts] = await Promise.all([
      this.repository.findProviders(),
      this.repository.countEventsByProvider(),
    ]);
    const countsById = new Map(counts.map(c => [c.providerId, c]));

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
        events24h: c?.events24h ?? 0,
        events7d: c?.events7d ?? 0,
        unprocessed: c?.unprocessed ?? 0,
        lastEventDate: iso(c?.lastEventDate ?? null),
      };
    });

    rows.sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        (a.name ?? a.clientId).localeCompare(b.name ?? b.clientId),
    );

    return {generatedAt: now.toISOString(), providers: rows};
  }
}
