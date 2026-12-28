---
title: Operations
description: CRON jobs, environment variables, deploys, dev tools and scripts.
order: 8
---

# Operations

## CRON jobs

All jobs are API routes in `apps/server/src/pages/api/cron/`. If `CRON_KEY` is set, call them with `?cron_key=<key>`.

| Endpoint | When | What it does |
| :------- | :--- | :----------- |
| `/api/cron/geo-event-fetcher` | Every 10 min | Fetch new detections and create site alerts |
| `/api/cron/site-incident-manager` | After the fetcher | Link alerts to incidents, close quiet incidents |
| `/api/cron/notification-creator` | After the incident manager | Queue notifications |
| `/api/cron/notification-sender` | After the creator | Send queued notifications |
| `/api/cron/sync-ro-users` | Daily | Sync projects, sites and profiles of Plant-for-the-Planet users |
| `/api/cron/db-cleanup` | Daily | Remove old geo events, verification requests and soft-deleted rows |

Run the first four in that order, so each step sees the last one's result. `vercel.json` schedules the fetcher; the rest run from an external scheduler.

`/api/cron/text-message-callback-handler` and `/api/callback/twilio` take delivery callbacks from SMS and WhatsApp providers.

## Other routes

| Route | Use |
| :---- | :-- |
| `/api/trpc/*` | The main API, used by the app and web pages |
| `/api/v1/fires` | Public fires API |
| `/api/public/sitealert` | Public site alert data |
| `/api/tests/notify`, `/sms`, `/whatsapp` | Send a test message (needs `cron_key`) |
| `/alert/[alertId]` | Public alert page |
| `/incident/[incidentId]` | Public incident page |
| `/verify/[alertMethodId]` | Verify an alert method |
| `/unsubscribe/[token]` | Unsubscribe from incident emails |
| `/docs` | This site |

## Environment variables

All server variables are checked in `apps/server/src/env.mjs`. Add new ones there and to `.env.sample`.

The Auth0 names and their old-name fallbacks are mapped in one place, `apps/server/src/server/admin/auth0Env.mjs`. `env.mjs` validates them, and the admin login reads them through the same file, because it also runs in `src/proxy.ts`.

| Group | Variables |
| :---- | :-------- |
| Database | `DATABASE_URL`, `DATABASE_URL_NON_POOLING`, `DATABASE_LOG_SLOWQUERY` |
| Auth | `AUTH0_DOMAIN`, `AUTH0_ISSUER`, `AUTH0_WEB_CLIENT_ID`, `AUTH0_WEB_CLIENT_SECRET`, `AUTH0_SESSION_SECRET`, `APP_BASE_URL` (see below) |
| Push | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY` |
| SMS and WhatsApp | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_WHATSAPP_NUMBER`, `WHATSAPP_PROVIDER`, `WHATSAPP_ENDPOINT_URL`, `WHATSAPP_ENDPOINT_AUTH_TOKEN`, `OPENWA_BASE_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID`, `ALERT_SMS_DISABLED`, `ALERT_WHATSAPP_DISABLED` |
| Email | `SMTP_URL`, `EMAIL_FROM`, `UNSUBSCRIBE_ENCRYPTION_KEY` |
| Data | `FIRMS_MAP_KEY`, `PROVIDER_CONCURRENCY`, `USE_REFACTORED_PIPELINE` |
| Incidents | `INCIDENT_RESOLUTION_HOURS`, `INCIDENT_PROXIMITY_KM`, `NOTIFICATION_BATCH_SIZE` |
| Platform | `PLANET_API_URL`, `NEXT_PUBLIC_HOST`, `PUBLIC_API_CACHING`, `CRON_KEY`, `ADMIN_FIRE_TESTS` |
| Monitoring | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_LOGTAIL_SOURCE_TOKEN` |

Set `SKIP_ENV_VALIDATION=1` to build without a full env (for example in CI).

### Admin dashboard login

`/admin` signs in with Auth0 through `/dash/login` (Google Workspace connection `plant-for-the-planet-org`) and needs a `User` with `roles = ROLE_ADMIN`.

- Keys fall back to the old names: `AUTH0_WEB_CLIENT_ID` to `NEXT_AUTH0_CLIENT_ID`, `AUTH0_WEB_CLIENT_SECRET` to `NEXT_AUTH0_CLIENT_SECRET`, `AUTH0_SESSION_SECRET` to `NEXTAUTH_SECRET` (at least 32 characters).
- `APP_BASE_URL` has no fallback. Set it in production; leave it unset on Vercel previews so the URL comes from the request.
- In the Auth0 app, `<base>/dash/login` must be an allowed callback URL and `<base>` an allowed logout URL.
- If the config is missing or invalid, `/admin` and `/dash/login` return 404 and a `[admin-auth]` warning is logged. Nothing else in the app is affected.

### Admin dashboard maps

Fire alerts, Fire incidents, and the user and site pages show a map beside the tables (above them on small screens). Click a row or a fire to focus it.

- The user page draws at most 200 sites and the newest 500 fires. An incident draws its newest 200 fires. The map says when some are left out.
- Site borders are simplified for the map, so they can be off by up to about 50 m.
- The `fa_admin_sidebar` cookie remembers if the sidebar is hidden.

### Fire tests

`/admin/tests` lets an admin make fires by hand and run the cron steps one by one. It is on in development. Anywhere else it needs `ADMIN_FIRE_TESTS=true`.

1. Pick users and their sites, then create fires.
2. Run the steps in the cron order: `geo-event-fetcher`, `site-incident-manager`, `notification-creator`, `notification-sender`.
3. Use **Add more fires** to test growing and merging incidents, and **End the fire now** to test the end message.

Good to know:

- The steps use the cron services, but only for rows of that test. They do not call the cron routes, which handle every waiting row.
- Fires, alerts, incidents and messages are saved in the normal tables and stay there. They carry `testRunId` in `data`.
- Only the picked users get messages, and each one starts with `[TEST]`. Sending is real and needs a confirmation.
- **Do not turn it on where the real crons run.** They also pick up test alerts, and would message everyone linked to the site, not only the picked users.
- `GEOSTATIONARY` is not offered, because its alerts never lead to a message.

## Deploy

- The server deploys to Vercel and Heroku. Heroku uses the root `heroku-postbuild` and `start` scripts.
- `yarn server build` runs `prisma migrate deploy` first, then `next build`. The docs pages are built at the same time.
- For push-related releases, follow the order in [Notifications](./notifications.md#release-order-for-push-changes).

## Dev-only API

When `NODE_ENV=development`, the `dev` tRPC router (`/api/trpc/dev.*`) lets you make test data:

| Procedure | Use |
| :-------- | :-- |
| `dev.isDevMode` | Check that dev tools are on |
| `dev.geoEvent.create` | Create one `GeoEvent` at a point |
| `dev.geoEvent.getProviders` | List providers |
| `dev.siteAlert.create` | Create one `SiteAlert` on a site |
| `dev.siteAlert.createBulk` | Create many alerts around a point (`count`, `radiusKm`) |
| `dev.siteAlert.getUserSites` | List your sites |

Sample data and incident test cases are in `apps/server/src/server/api/routers/dev/*.txt`.

## Scripts

### PostGIS triggers

`scripts/postgis/create-postgis-triggers.sql` creates the triggers that build `Site.detectionGeometry` and `Site.slices`. Run it on every new database.

### Import protected areas

`scripts/import-npa/` loads the World Database on Protected Areas into `ProtectedArea`.

```bash
cd scripts/import-npa
bash ./natural_protected_areas.sh --env development --url "<zip_url>" --dburl "<database_url>"
```

Or with Docker:

```bash
docker build -t natural_protected_areas:latest .
docker-compose run natural_protected_areas --env development --url "<zip_url>" --dburl "<database_url>"
```
