---
title: Native App
description: Run, configure and test the React Native app.
order: 7
---

# Native App

The mobile app lives in `apps/nativeapp`. It is the main app for end users: sign in, add sites, add alert methods and see fires on a map.

## Stack

| Part | Tool |
| :--- | :--- |
| Framework | React Native with TypeScript |
| Navigation | React Navigation |
| State and data | Redux Toolkit, React Query, tRPC client |
| Maps | Mapbox (`@rnmapbox/maps`) |
| Sign-in | Auth0 (Plant-for-the-Planet accounts) |
| Push | Firebase Cloud Messaging + Notifee |
| Errors | Sentry |

## Folder layout

```
apps/nativeapp/app/
├── api/         tRPC queries and mutations
├── components/  shared UI
├── contexts/    React contexts (push, auth, ...)
├── hooks/       feature hooks
├── redux/       store and slices
├── routes/      navigators
├── screens/     one folder per screen
├── services/    push notifications and other services
└── utils/
```

## Run it

Set up your machine with the [React Native environment guide](https://reactnative.dev/docs/set-up-your-environment) first. Then from the repo root:

```bash
yarn nativeapp start      # Metro bundler
yarn nativeapp ios
yarn nativeapp android
```

## Environment

The app reads its `.env` through `react-native-config`. Ask the team for the real values. Never commit secret tokens.

| Variable | Use |
| :------- | :-- |
| `API_URL` | tRPC endpoint, for example `http://localhost:3000/api/trpc` (iOS simulator) or `http://10.0.2.2:3000/api/trpc` (Android emulator) |
| `NEXT_API_URL` | Same server, used in a few places |
| `AUTH0_CLIENT_ID`, `AUTH0_DOMAIN` | Sign-in |
| `MAPBOXGL_ACCCESS_TOKEN`, `MAPBOXGL_DOWNLOAD_TOKEN` | Maps |
| `SENTRY_DSN` | Crash reports |

Server URLs:

| Target | URL |
| :----- | :-- |
| Develop | `https://fire-alert-git-develop-planetapp.vercel.app/api/trpc` |
| Production | `https://firealert.plant-for-the-planet.org/api/trpc` |

Push needs no `.env` value. Firebase config comes from `android/app/google-services.json` and `ios/FireAlert/GoogleService-Info.plist`. See [Notifications](./notifications.md#push-devices).

## Tests

```bash
yarn nativeapp test
```

Tests are in `apps/nativeapp/__tests__/` (unit, integration and performance), run with Jest.
