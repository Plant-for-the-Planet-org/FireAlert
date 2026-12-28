import {type PrismaClient} from '@prisma/client';
import {type MultiPolygon, type Point, type Polygon} from 'geojson';

export type SiteShape = Point | Polygon | MultiPolygon;

/**
 * Site borders for the admin maps, by site id. Large borders are simplified,
 * at most 0.0005 degrees (about 50 m) and less for small sites, because
 * protected areas can have many thousands of points.
 */
export async function getSiteShapes(
  prisma: PrismaClient,
  siteIds: string[],
): Promise<Record<string, SiteShape>> {
  const ids = Array.from(new Set(siteIds));
  if (ids.length === 0) return {};
  const rows = await prisma.$queryRaw<{id: string; shape: string}[]>`
    SELECT "id", ST_AsGeoJSON(
      ST_SimplifyPreserveTopology(
        "originalGeometry",
        LEAST(0.0005, sqrt(ST_Area("originalGeometry")) / 100)
      ), 5
    ) AS "shape"
    FROM "Site"
    WHERE "id" = ANY(${ids}) AND "originalGeometry" IS NOT NULL
  `;
  return Object.fromEntries(
    rows.map(r => [r.id, JSON.parse(r.shape) as SiteShape]),
  );
}
