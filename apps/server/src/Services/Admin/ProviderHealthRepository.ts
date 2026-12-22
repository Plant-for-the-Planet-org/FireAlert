import {type PrismaClient} from '@prisma/client';

export interface ProviderRow {
  id: string;
  name: string | null;
  clientId: string;
  type: string;
  isActive: boolean;
  fetchFrequency: number | null;
  lastRun: Date | null;
}

export interface ProviderEventCounts {
  providerId: string;
  events24h: number;
  events7d: number;
  unprocessed: number;
  lastEventDate: Date | null;
}

type CountRow = Omit<
  ProviderEventCounts,
  'events24h' | 'events7d' | 'unprocessed'
> & {
  events24h: bigint;
  events7d: bigint;
  unprocessed: bigint;
};

/**
 * Read-only data access for the admin provider health report.
 */
export class ProviderHealthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findProviders(): Promise<ProviderRow[]> {
    return this.prisma.geoEventProvider.findMany({
      select: {
        id: true,
        name: true,
        clientId: true,
        type: true,
        isActive: true,
        fetchFrequency: true,
        lastRun: true,
      },
    });
  }

  /**
   * Detection counts per provider. GeoEvent timestamps are stored as UTC
   * without time zone, so comparisons use (now() AT TIME ZONE 'UTC'), like
   * the fetcher cron does.
   */
  async countEventsByProvider(): Promise<ProviderEventCounts[]> {
    const rows = await this.prisma.$queryRaw<CountRow[]>`
      SELECT
        "geoEventProviderId" AS "providerId",
        COUNT(*) FILTER (WHERE "eventDate" >= (now() AT TIME ZONE 'UTC') - INTERVAL '24 hours') AS "events24h",
        COUNT(*) FILTER (WHERE "eventDate" >= (now() AT TIME ZONE 'UTC') - INTERVAL '7 days') AS "events7d",
        COUNT(*) FILTER (WHERE "isProcessed" = false) AS "unprocessed",
        MAX("eventDate") AS "lastEventDate"
      FROM "GeoEvent"
      GROUP BY "geoEventProviderId"
    `;
    return rows.map(r => ({
      providerId: r.providerId,
      events24h: Number(r.events24h),
      events7d: Number(r.events7d),
      unprocessed: Number(r.unprocessed),
      lastEventDate: r.lastEventDate,
    }));
  }
}
