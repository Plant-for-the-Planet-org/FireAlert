---
title: Geo Event Providers
description: Where fire detections come from, and how the world is split into slices.
order: 4
---

# Geo Event Providers

A **GeoEvent provider** is a data source that gives us fire or heat detections. Each row in the `GeoEventProvider` table is one configured source.

## Current providers

| Client key | Class | Source |
| :--------- | :---- | :----- |
| `FIRMS` | `NasaGeoEventProviderClass.ts` | NASA FIRMS area API (MODIS, VIIRS, LANDSAT). Pulls CSV for a bounding box. |
| `GOES-16` | `GOES16GeoEventProviderClass.ts` | GOES-16 geostationary data through Google Earth Engine. |

Both live in `apps/server/src/Services/GeoEventProvider/ProviderClass/`. `SampleGeoEventProviderClass.ts` is a starting point for new ones.

## How a fetch works

1. `geo-event-fetcher` loads the active providers that are due, based on `fetchFrequency` and `lastRun`.
2. For each provider it picks the client class by key from `GeoEventProviderClassRegistry.ts`.
3. The class calls `getLatestGeoEvents(...)` with the provider's `config` (`bbox`, `slice`, `apiUrl`).
4. Events are normalized, de-duplicated and saved as `GeoEvent` rows.
5. New events are matched against site detection areas to create `SiteAlert` rows.

`PROVIDER_CONCURRENCY` (default 3) limits how many providers run at once. `FIRMS_MAP_KEY` sets the NASA key; if it is empty, the key in the provider row is used.

The newer service-based pipeline runs when `USE_REFACTORED_PIPELINE=true`. The legacy path is still the default.

## Add a provider

1. Copy `SampleGeoEventProviderClass.ts` and implement `getKey()` and `getLatestGeoEvents()`.
2. Register it in `GeoEventProviderClassRegistry.ts`.
3. Insert a `GeoEventProvider` row with `clientApiKey`, `clientId`, `fetchFrequency`, `isActive` and a `config` that has `bbox` and `slice`.

## Geo slices

To keep each request small, the world is split into horizontal and vertical slices. Each provider row covers one slice, so the load on NASA's API and on our database stays even. Slices are not equal in land area.

A site can be at most 1 million hectares, so it belongs to at most two slices. The PostGIS trigger in `scripts/postgis/create-postgis-triggers.sql` sets `Site.slices` when a site is saved.

![Geo slices](/docs/geoslice.png)

| Slice | Bounding box | Covers |
| :---- | :----------- | :----- |
| 10 | `-180,-90,180,-30` | Antarctica and southern South America |
| 21 | `-180,-30,-60,-15` | West of mid-lower South America |
| 22 | `-60,-30,30,-15` | East of mid-lower South America, west of southern Africa |
| 23 | `30,-30,180,-15` | East of southern Africa, northern Australia |
| 31 | `-180,-15,-60,0` | West of mid-upper South America |
| 32 | `-60,-15,30,0` | East of mid-upper South America, west of central Africa |
| 33 | `30,-15,180,0` | East of central Africa, Papua New Guinea, parts of Indonesia |
| 41 | `-180,0,-60,15` | West of northern South America |
| 42 | `-60,0,30,15` | East of northern South America, west of upper-mid Africa |
| 43 | `30,0,180,15` | East of upper-mid Africa, southern South Asia |
| 51 | `-180,15,-60,30` | Southern North America (Mexico, Cuba) |
| 52 | `-60,15,30,30` | West of northern Africa |
| 53 | `30,15,180,30` | East of northern Africa, southern Middle East, northern South Asia |
| 61 | `-180,30,-60,45` | Most of the United States |
| 62 | `-60,30,30,45` | South-western Europe |
| 63 | `30,30,180,45` | Northern Middle East, Central Asia |
| 70 | `-180,45,180,60` | Northern US, Europe, Asia, most of Russia |
| 80 | `-180,60,180,90` | Greenland, the Arctic, northern Russia |

The shapes are in [geoslice.geojson](/docs/geoslice.geojson).

> A bounding box is `minLon,minLat,maxLon,maxLat`. GeoJSON always puts longitude first.
