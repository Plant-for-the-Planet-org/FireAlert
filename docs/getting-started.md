---
title: Getting Started
description: Set up FireAlert on your machine and run the server, the app and these docs.
order: 2
---

# Getting Started

## What you need

- Node.js 26 (LTS). The exact version is in `.nvmrc`.
- Yarn 4, through Corepack. The version is set by `packageManager` in `package.json`.
- PostgreSQL with the PostGIS extension

## 1. Clone and install

```bash
git clone https://github.com/Plant-for-the-Planet-org/FireAlert
cd FireAlert
nvm install              # uses the version in .nvmrc
npm install -g corepack  # Node 25 and newer no longer ship Corepack
corepack enable          # `yarn` now picks the version this repo asks for
yarn install
```

If you switch to a branch that still uses Yarn 1, run `yarn install` again. Corepack picks the right Yarn for each branch.

## 2. Add your `.env`

Copy `.env.sample` twice: to `apps/server/.env` for the server, and to `.env` in the repo root for the native app.

The server's local scripts (`dev:local`, `build:local`, `start:local`) read only `apps/server/.env`. The `db:*` scripts read it first, then the root `.env` for anything missing. The plain `dev`, `build` and `start` scripts load the root `.env` first, so a key in both files takes the root value.

`AUTH0_DOMAIN` must start with `https://`.

The two values you need to boot the server are the database URLs:

```bash
DATABASE_URL=postgresql://user:password@localhost:5432/firealert
DATABASE_URL_NON_POOLING=postgresql://user:password@localhost:5432/firealert
```

`DATABASE_URL_NON_POOLING` must point at a port that does **not** pool connections (on Supabase, use port 5432). Prisma migrations fail otherwise.

When you add a new server variable, also add it to the schema in `apps/server/src/env.mjs`. See [Operations](./operations.md#environment-variables) for the full list.

## 3. Set up the database

```bash
yarn server db:deploy   # run all migrations
yarn server db:reset    # wipe and re-create (local only)
```

The PostGIS triggers that build each site's detection area and pick its geo slice are in `scripts/postgis/create-postgis-triggers.sql`. Run it once on a new database.

## 4. Run the apps

```bash
yarn dev:local           # server on http://localhost:3000, uses apps/server/.env
yarn nativeapp start     # Metro bundler
yarn nativeapp ios       # or: yarn nativeapp android
```

For the native app setup (env vars, simulators, tests) see [Native App](./native-app.md).

## 5. Read the docs locally

The docs are part of the server. With `yarn dev:local` running, open [http://localhost:3000/docs](http://localhost:3000/docs). Edits to files in `docs/` show up on reload.

## Useful scripts

| Command | What it does |
| :------ | :----------- |
| `yarn server db:migrate` | Create a new migration from schema changes |
| `yarn server db:generate` | Re-generate the Prisma client |
| `yarn server db:studio` | Open Prisma Studio |
| `yarn server lint` | Lint the server |
| `yarn nativeapp test` | Run the native app Jest tests |
