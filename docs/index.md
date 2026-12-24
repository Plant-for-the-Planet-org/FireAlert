---
title: Overview
description: What FireAlert is and how this documentation is organized.
order: 1
---

# FireAlert

FireAlert tells people when satellites detect a fire or heat anomaly near the forest they care about. It is built by Plant-for-the-Planet and is part of ForestCloud.

The data comes from NASA FIRMS (MODIS, VIIRS, LANDSAT) and from geostationary satellites (GOES-16). Users draw or sync the sites they want to watch, pick how they want to be told, and FireAlert does the rest.

## What it does

- Watches user sites (Point, Polygon, MultiPolygon) and protected areas for new fire detections.
- Groups nearby detections into one **fire incident**, so people get a clear start and end message instead of a flood.
- Sends alerts by **push (device)**, **email**, **SMS**, **WhatsApp** and **webhook**.
- Syncs project sites from the Plant-for-the-Planet platform and supports Single Sign-On.
- Is easy to extend with new data providers and new alert methods.

## The two apps

| App | Path | What it is |
| :-- | :--- | :--------- |
| Server | `apps/server` | Next.js app. tRPC API, CRON jobs, public alert and incident pages, and this docs site. |
| Native app | `apps/nativeapp` | React Native app for iOS and Android. The main app for end users. |

Both live in one Yarn workspace. Shared TypeScript config is in `packages/tsconfig`.

## Who uses it

- **Forest managers and conservation teams** who watch their own sites.
- **Plant-for-the-Planet users** (restoration organizations) whose project sites sync in automatically.
- **Protected area watchers** who follow a protected area they do not own.
- **Admins and support** who manage providers and help users with alert methods.

## Where to go next

- New to the code? Start with [Getting Started](./getting-started.md).
- Want the big picture? Read [Architecture](./architecture.md).
- Working on alerts? See [Fire Incidents](./fire-incidents.md) and [Notifications](./notifications.md).

## About these docs

Every page here is a Markdown file in the repo-root `docs/` folder. The server renders them at `/docs`. To add a page, create `docs/<name>.md` with a `title` and `order` in the front matter. It shows up in the sidebar on the next build.
