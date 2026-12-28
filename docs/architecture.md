---
title: Architecture
description: How data flows from satellites to a user's phone, and where the code lives.
order: 3
---

# Architecture

FireAlert is a pipeline of CRON jobs. Each job does one step and leaves its result in the database for the next job.

```mermaid
flowchart LR
  P[GeoEvent providers<br/>FIRMS, GOES-16] --> GE[GeoEvent]
  GE --> SA[SiteAlert]
  SA --> SI[SiteIncident]
  SA --> N1[Notifications<br/>device, webhook]
  SI --> N2[Notifications<br/>email, sms, whatsapp]
  N1 --> S[Notifier]
  N2 --> S
```

## The pipeline

1. **Fetch** (`geo-event-fetcher`): each active `GeoEventProvider` pulls new detections and stores them as `GeoEvent` rows.
2. **Match**: new events are checked against each site's `detectionGeometry` with PostGIS. A hit becomes a `SiteAlert`.
3. **Group** (`site-incident-manager`): alerts close to each other on the same site are grouped into a `SiteIncident`. Quiet incidents are closed.
4. **Queue** (`notification-creator`): one `Notification` row per alert method, per alert or per incident.
5. **Send** (`notification-sender`): each notification goes out through the right `Notifier`.

See [Operations](./operations.md#cron-jobs) for the endpoints and run order.

## Main data models

| Model | What it holds |
| :---- | :------------ |
| `User` | Account. `isPlanetRO` marks Plant-for-the-Planet restoration organizations. |
| `Site` | An area to watch. Has `geometry`, `radius` and a computed `detectionGeometry`. |
| `Project` | A Plant-for-the-Planet project. Its sites are synced in. |
| `ProtectedArea` / `SiteRelation` | Protected areas and who follows them. |
| `GeoEventProvider` | A configured data source (client id such as `LANDSAT_NRT`, API key, fetch frequency, config with its geo slice). |
| `GeoEvent` | One raw detection, normalized. |
| `SiteAlert` | A detection that hit a site. Links to a `SiteIncident`. |
| `SiteIncident` | A group of alerts on one site over time. |
| `AlertMethod` | Where to send alerts: device, email, sms, whatsapp or webhook. |
| `Notification` | One message to one alert method. |

The schema is in `apps/server/prisma/schema.prisma`.

## Server layout

```
apps/server/
├── prisma/                 schema and migrations
├── public/                 static files (also docs images)
└── src/
    ├── proxy.ts            Next.js proxy (middleware): admin login routes only
    ├── pages/              Next.js pages and API routes
    │   ├── api/cron/       CRON endpoints
    │   ├── api/trpc/       tRPC handler
    │   ├── alert/          public alert page
    │   ├── incident/       public incident page
    │   ├── admin/          admin dashboard (ROLE_ADMIN only)
    │   ├── dash/login      admin login page, also the Auth0 callback
    │   └── docs/           this docs site
    ├── server/api/routers/ tRPC routers (site, alert, alertMethod, siteIncident, user, project, ...)
    ├── server/admin/       admin login: Auth0 client, env, routes, role check
    ├── Components/admin/   admin UI (shadcn/ui, styles scoped to #admin-root)
    ├── Services/           business logic
    │   ├── Admin/          admin reports (overview, providers, messages, incidents, usage, look up)
    │   ├── GeoEventProvider/
    │   ├── GeoEvent/
    │   ├── SiteAlert/
    │   ├── SiteIncident/
    │   ├── Notifications/
    │   └── Notifier/
    ├── repositories/       shared data access
    └── utils/
```

## Built to extend

- **New data source**: add a class in `Services/GeoEventProvider/ProviderClass/` and register it in `GeoEventProviderClassRegistry.ts`. See [Geo Event Providers](./geo-event-providers.md).
- **New alert method**: add a class in `Services/Notifier/Notifier/` that extends `Notifier` and register it in `NotifierRegistry.ts`. See [Notifications](./notifications.md).

## Tech stack

| Part | Tools |
| :--- | :---- |
| Server | Next.js (Pages Router), tRPC, Prisma, PostgreSQL + PostGIS, Turf |
| Native app | React Native, React Navigation, Redux Toolkit, React Query, tRPC client, Mapbox |
| Sending | Firebase Cloud Messaging, OneSignal (legacy), Nodemailer, Twilio, WhatsApp (own endpoint or OpenWA) |
| Monitoring | Sentry, Logtail |
