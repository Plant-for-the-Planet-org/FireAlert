# Native app upgrade plan

Date: 2026-12-21. Versions checked on npm and the official blogs on this date.

**Decision: path (a), done in this PR.** RN 0.89.1 on the New Architecture. Extra findings while doing it:

- React Native Firebase 27 gets Firebase through Swift Package Manager (CocoaPods Firebase stopped at 12.19.3). That needs dynamic pod linkage, so the Podfile now uses `use_frameworks! :linkage => :dynamic`.
- `@rnmapbox/maps` 10.3 uses Mapbox Maps SDK v11 on iOS (was v10). Its latest release (10.3.19) does not build with RN 0.89 on either platform, so `scripts/patch-rnmapbox.js` fixes two source lines in `node_modules` (runs on `yarn install` and from the Podfile). Remove it when rnmapbox supports RN 0.89.
- `react-native-auth0` 6 needs Android `minSdkVersion` 26 (was 24). Android 7.x devices are dropped.
- The server workspace pins React 19.1.0 and yarn nests that copy under shared packages (`@tanstack/react-query`, `@trpc/react-query`). Metro and Jest now always resolve React from the app, so the bundle has one React (19.3.0). Bumping the server to React 19.3 would remove the nested copies.
- Kept on purpose: Babel 7, Jest 29, ESLint 8, TypeScript 6 (what the RN 0.89 template uses), React 19.3.0 exact (must match the RN renderer).

## Where we are today

- `react-native` 0.81.4, `react` 19.1.0, `@react-native-community/cli` 15.0.1. Bare RN CLI, no Expo.
- **Old Architecture.** `newArchEnabled=false` in `android/gradle.properties` and `RCT_NEW_ARCH_ENABLED=0` in `ios/Podfile`.
- iOS: Swift `AppDelegate` with Firebase setup and custom universal link and URL scheme code. Static frameworks (Firebase + Reanimated 3).
- Android: Kotlin `MainActivity` / `MainApplication`, Mapbox Maven repo with `MAPBOX_DOWNLOADS_TOKEN`, Google Services plugin.
- CI (`ubuntu_build_test.yml`): installs and lints only. No native build in CI. No EAS.

## The big fact that drives this plan

React Native 0.82 and later run **only on the New Architecture**. You can not turn it off. Interop layers still let many old-style libraries run, but some do not. So any move past 0.81 (path a or path b) must first get the app working on the New Architecture. This is most of the risk, and it is the same work on both paths.

Latest versions today:

| What | Latest |
|---|---|
| React Native | 0.89.1 (released Dec 2026) |
| React | 19.3.1 |
| RN Community CLI | 21.1.2 |
| Expo SDK (stable) | 58 (`expo` 58.1.4), ships RN 0.88.2 and React 19.3.0 |
| Expo SDK 59 | beta, ships RN 0.89.1 |

RN 0.83, 0.86 and 0.88 had no user facing breaking changes. 0.87 made deep imports (`react-native/Libraries/*`) a type error. We have none. 0.89 makes SwiftPM the default for **new** CLI apps; existing CocoaPods apps keep working.

## Native modules and their status

| Package (today) | Latest | New Arch | On path (a) RN CLI | On path (b) Expo |
|---|---|---|---|---|
| `@rnmapbox/maps` 10.1.42 | 10.3.19 | yes | bump | has Expo config plugin (`expo >=47` peer). Needs download token as build secret |
| `@react-native-firebase/app` + `messaging` 25.1 | 27.2.0 | yes | bump, keep static frameworks | has config plugin, needs `expo-build-properties` for static frameworks |
| `@notifee/react-native` 9.1.8 | 9.1.8 (repo archived Apr 2026) | not maintained | **replace** with `react-native-notify-kit` 10.11 (drop-in fork, New Arch only) | same swap, or move to `expo-notifications` (rewrite) |
| `react-native-auth0` 4.6 | 6.2.1 (needs RN >=0.82) | yes | bump 2 majors, check API changes | has config plugin |
| `react-native-reanimated` 3.19 | 4.8.1 (+ `react-native-worklets` 0.14) | v4 is New Arch only | bump to v4, add worklets, change babel plugin | same (SDK 58 pins 4.7.1) |
| `@gorhom/bottom-sheet` 5.2.7 | 5.2.14 | yes | bump | same |
| `react-native-gesture-handler` 2.28 | 3.5.1 | yes | major bump, check API | SDK 58 pins ~3.3 |
| `react-native-screens` 4.16, `safe-area-context` 5.6 | 4.31 / 5.11 | yes | bump | pinned by SDK |
| `react-native-svg` 15.12 | 15.16 | yes | bump | pinned by SDK |
| `lottie-react-native` 7.2 | 7.5 | yes | bump | pinned by SDK |
| `@react-native-async-storage/async-storage` 2.2 | 3.2.1 | yes | major bump (check API) | SDK 58 still pins 2.2.0 |
| `@react-native-community/netinfo` 11.4 | 12.1 | yes | bump | pinned by SDK |
| `react-native-device-info` 14 | 15.0.2 | yes | bump | or `expo-device` / `expo-application` |
| `react-native-fs` 2.20 | 2.20.0 (stale since Feb 2025) | interop only | replace with `@dr.pogodin/react-native-fs` 2.41 (drop-in, maintained) | or `expo-file-system` (rewrite of 1 file) |
| `react-native-geolocation-service` 5.3.1 | 5.3.1 (stale since 2022) | interop only | keep on interop, test hard; fallback `@react-native-community/geolocation` | `expo-location` (rewrite of 4 files) |
| `react-native-splash-screen` 3.3 | 3.5.0 | check | bump, or move to `react-native-bootsplash` 7.4 | `expo-splash-screen` |
| `sp-react-native-in-app-updates` 1.5 | 2.0.0 | check | major bump | no Expo plugin, needs custom plugin or stays bare |
| `react-native-linear-gradient` 2.8.3 | 2.8.3 | yes | keep | or `expo-linear-gradient` |
| `@react-native-documents/picker` 10.1 | 12.1.0 | yes | major bump | has config plugin, or `expo-document-picker` |
| JS only UI libs (`react-native-switch`, `dropdown-picker`, `toast-notifications`, `phone-number-input`) | unchanged, old | n/a | keep, test | same |

### Likely unused (to confirm with depcheck in step 2)

Not imported anywhere in `app/`: `react-dom`, `mapbox-gl` (web only peer of rnmapbox), `@react-native-documents/viewer`, `@twotalltotems/react-native-otp-input`, `react-native-modal`, `@trpc/client`, `@trpc/server` (check type imports), `@babel/runtime`. Keep `react-native-screens`, `safe-area-context`, `reanimated` (peers of navigation and bottom sheet).

## Feature by feature

**Push.** The app uses FCM through `@react-native-firebase/messaging` plus Notifee for local display. OneSignal is only a legacy type in code (`PushProvider = 'ONESIGNAL'`), there is no OneSignal SDK. Both paths: swap Notifee for `react-native-notify-kit`. On Expo, Firebase needs its config plugin plus `GoogleService-Info.plist` / `google-services.json` wired in `app.config`.

**Maps.** `@rnmapbox/maps` works on both. Path (a): keep the Podfile hooks and Maven repo. Path (b): the config plugin replaces them, the download token moves to an env var at prebuild.

**Auth0.** `react-native-auth0` 4 → 6 on both paths. v6 needs RN >= 0.82. Callback URL schemes stay the same. Expo has a plugin for the scheme setup.

**Deep linking.** Today: custom code in `AppDelegate.swift` for universal links and `firealert://`, plus manual intent filters in `AndroidManifest.xml`. Path (a): keep as is, merge carefully with the Upgrade Helper diff (RN 0.88 added `SceneDelegate` support). Path (b): move to `app.config` (`scheme`, `ios.associatedDomains`, `android.intentFilters`) and port any custom AppDelegate logic into an Expo AppDelegate subscriber or a local config plugin.

**Build and CI.** Path (a): same tools (Xcode, Gradle, CocoaPods). CI stays lint only unless we add a build job. Path (b): add `expo` + `expo-dev-client`, `ios/` and `android/` become generated (CNG) or stay checked in (bare + Expo modules). Release signing, ProGuard, Mapbox token and Firebase files all move into config plugins. EAS is optional but most Expo docs assume it.

## Path (a): stay on RN CLI, upgrade to 0.89.1

Steps:
1. On 0.81, turn on New Architecture on both platforms. Swap Notifee → notify-kit, `react-native-fs` → `@dr.pogodin/react-native-fs`. Build and smoke test iOS and Android. This is the risky step.
2. Upgrade RN 0.81 → 0.89.1 with the Upgrade Helper diff (template files: Podfile, AppDelegate, gradle, MainApplication, metro, babel). CLI 15 → 21. `@react-native/*` packages to 0.89.
3. Bump Reanimated 3 → 4 (+ worklets), gesture handler 2 → 3, auth0 4 → 6, Firebase 25 → 27, async storage 2 → 3, then minor bumps.
4. Remove unused packages. `pod install`. tsc, jest, iOS and Android builds.

Effort: iOS medium, Android medium. Roughly 2 to 4 days of work plus device testing.
Risk: medium. New Arch switch and the few stale libs (geolocation, splash, in-app updates) are the risks. Everything else is version bumps.
Upside: smallest diff, same build setup, latest RN today.
Downside: we keep owning native template upgrades by hand each release.

## Path (b): move to Expo SDK 58 (RN 0.88)

Steps: all of path (a) step 1 (New Arch is still required), plus install `expo`, write `app.config.ts` with plugins for Mapbox, Firebase, Auth0, document picker, build properties, splash, deep links and associated domains, port the custom AppDelegate code, decide CNG (delete `ios/`, `android/`) or bare. Optionally move geolocation, fs and device info to `expo-*` modules. Rework CI and release signing.

Effort: iOS high, Android high. Roughly 1.5 to 3 weeks, mostly config plugin work and release pipeline testing.
Risk: high for one PR. Two migrations at once (New Arch and Expo). `sp-react-native-in-app-updates` has no plugin. Universal link handling and Firebase static frameworks need care. SDK 58 is one RN version behind (0.88); SDK 59 with 0.89 is still beta.
Upside: easier upgrades later (one `expo install --fix` per SDK), good modules for location, files, notifications, OTA updates via EAS.
Downside: much bigger PR, new tooling for the team, harder to review in a stack.

## Recommendation

**Path (a): stay on RN CLI and go to RN 0.89.1 in this PR.** The hard part on both paths is the New Architecture switch, and path (a) does only that plus version bumps. Expo can be its own project later. After this PR the app will already be on New Arch and maintained libs, which makes a later Expo move much smaller (mostly config plugins).

Order of commits in step 2:
1. Enable New Arch on 0.81 + swap Notifee and react-native-fs.
2. RN 0.81 → 0.89.1 template changes (Upgrade Helper).
3. Library majors (Reanimated 4, gesture handler 3, auth0 6, Firebase 27, async storage 3, others).
4. Remove unused packages.
5. Minor and patch bumps, lockfile, pods.

## Sources

- [React Native 0.82, New Architecture only](https://reactnative.dev/blog/2025/10/08/react-native-0.82)
- [React Native 0.88 release](https://reactnative.dev/blog/2026/10/19/react-native-0.88)
- [React Native 0.89 release](https://reactnative.dev/blog/2026/12/09/react-native-0.89)
- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- [Expo SDK 59 beta](https://expo.dev/changelog/sdk-59-beta)
- [Notifee archived, notify-kit replacement](https://dev.to/marco_crupi/notifee-is-archived-heres-a-maintained-new-architecture-drop-in-replacement-3ib5)
- npm registry (`npm view`) for all version numbers, and `expo@58.1.4` `bundledNativeModules.json` for SDK pins.
