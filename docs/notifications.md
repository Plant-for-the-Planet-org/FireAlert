---
title: Notifications
description: How alerts are routed, queued and sent, including push device sync.
order: 6
---

# Notifications

Users add **alert methods** (`AlertMethod` rows). A method must be verified and enabled before it gets messages.

| Method | Sent through | Sent per |
| :----- | :----------- | :------- |
| `device` | Firebase Cloud Messaging, or OneSignal for old app versions | Each alert |
| `webhook` | HTTP POST to the user's URL | Each alert |
| `email` | SMTP (Nodemailer) | Incident start and end |
| `sms` | Twilio | Incident start and end |
| `whatsapp` | The gateway picked with `WHATSAPP_PROVIDER` | Incident start and end |

The split lives in `Services/Notifications/NotificationRoutingConfig.ts`. Real-time methods (device, webhook) get every alert. Human-facing methods (email, sms, whatsapp) only get incident boundaries, so people are not spammed. See [Fire Incidents](./fire-incidents.md).

## Flow

```mermaid
flowchart TD
  SA[New SiteAlert] --> CN[CreateNotifications<br/>device, webhook]
  SI[SiteIncident started or ended] --> CIN[CreateIncidentNotifications<br/>email, sms, whatsapp]
  CN --> SN[SendNotifications]
  CIN --> SIN[SendIncidentNotifications]
  SN --> R[NotifierRegistry]
  SIN --> R
  R --> D[Device / Webhook / Email / SMS / WhatsApp Notifier]
```

- `notification-creator` runs both creators. It skips incidents with `STOP_ALERTS`, end messages for incidents that only had one alert, and end messages for parents that merged into a child.
- `notification-sender` sends what is queued. Incident messages move through `START_SCHEDULED → START_SENT` and `END_SCHEDULED → END_SENT` (and the `MERGE_*` versions).
- On a hard failure, `handleFailedNotification` raises the method's `failCount` and turns it off after too many failures.
- SMS and WhatsApp can be switched off with `ALERT_SMS_DISABLED` and `ALERT_WHATSAPP_DISABLED` (both `true` by default).
- Incident emails include an unsubscribe link (`UNSUBSCRIBE_ENCRYPTION_KEY` signs the token).

## Add an alert method

1. Create a class in `Services/Notifier/Notifier/` that extends `Notifier`.
2. Add it to `NotifierRegistry.ts`.
3. Add the method to `NotificationRoutingConfig.ts` as per-alert or per-incident.

## WhatsApp

`WhatsAppNotifier` does not know which gateway is used. It calls a `WhatsAppProvider` (`Services/WhatsApp/`), picked with `WHATSAPP_PROVIDER`.

| `WHATSAPP_PROVIDER` | Gateway | Needs |
| :------------------ | :------ | :---- |
| `webhook` (default) | Our own endpoint, gets the raw notification | `WHATSAPP_ENDPOINT_URL`, `WHATSAPP_ENDPOINT_AUTH_TOKEN` |
| `openwa` (trial) | Self-hosted [OpenWA](https://github.com/rmyndharis/OpenWA), sends plain text from a linked WhatsApp account | `OPENWA_BASE_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID` |

A provider reports why a send failed, and the notifier acts on it:

| Reason | Example | Result |
| :----- | :------ | :----- |
| `gateway_error` | Wrong key, session offline, timeout | Logged. The user's method is not touched. |
| `recipient_unreachable` | The number has no WhatsApp account | Raises `failCount`, off after 3 |
| `recipient_revoked` | `webhook` answers 401, 403 or 404 | The user must verify again |

As with email and SMS, a failed incident message is marked as skipped and is not sent again.

### Try OpenWA

1. In the OpenWA dashboard, create a session and scan the QR code with the sending phone. Wait until its status is `ready`.
2. Create an API key with the `operator` role.
3. Set `ALERT_WHATSAPP_DISABLED=false`, `WHATSAPP_PROVIDER=openwa` and the three `OPENWA_*` variables. `OPENWA_SESSION_ID` is the session's id, not its name.
4. Restart the server and open `/api/tests/whatsapp?phoneNumber=<number>` (add `cron_key` if `CRON_KEY` is set). It only works in development.

OpenWA is not an official WhatsApp API, and WhatsApp can ban the sending number. Use a spare number, and an official provider for production.

### Switch to another provider

1. Add a class in `Services/WhatsApp/` that implements `WhatsAppProvider`. `send` gets the full notification (`otp`, `siteName`, `alert`), so it can fill message templates.
2. Add it to `getWhatsAppProvider` in `Services/WhatsApp/index.ts`, and its name and variables to `env.mjs`.
3. Set `WHATSAPP_PROVIDER`.

The app shows WhatsApp in its settings only when the server has it switched on. It also blocks Indian numbers itself (`DISABLE_WHATSAPP_COUNTRY_CODE`), whatever the provider allows.

## Push devices

Each phone is an `AlertMethod` with `method: 'device'`. The `pushProvider` column says how to send:

| `pushProvider` | `destination` holds | Sent through |
| :------------- | :------------------ | :----------- |
| `FCM` | FCM registration token | Firebase |
| `ONESIGNAL` | OneSignal player ID | OneSignal |
| `NULL` | Legacy OneSignal ID (before FCM) | OneSignal |

### Keeping devices in sync

The app keeps its row in sync, so alerts still reach the right phone after a reinstall, token change, permission change or account switch.

| Case | Result |
| :--- | :----- |
| Fresh install | Create a new row |
| Upgrade from OneSignal | Create an FCM row, then the server soft-deletes the OneSignal row |
| Reinstall or token change | Create a row with the new token, then soft-delete the old one |
| Permission change | Update `isEnabled` |
| Account switch | Soft-delete the other user's row with the same token |

The app **never deletes first**. If the create fails, the old row keeps working.

Key files:

- App: `contexts/PushNotificationContext.tsx`, `services/PushNotification/PushNotificationStateManager.ts`, `services/PushNotification/deviceSyncLogic.ts`, `hooks/notification/useDeviceAlertMethodSync.ts`
- Server: `server/api/routers/alertMethod.ts` (`createAlertMethod`), `utils/routers/alertMethod.ts` (`retireReplacedDeviceRows`), `Services/Notifier/Notifier/DeviceNotifier.ts`, `server/firebaseAdmin.ts`

### Good to know

- The mobile tRPC client wraps every payload in `{ json: ... }`. Without it the server returns a "Required" Zod error.
- FCM `data` values must be strings. The server converts them with `toFcmData`.
- FCM does not show a banner while the app is open, so the app shows it with Notifee.
- Only invalid-token FCM errors raise `failCount`. Temporary errors do not.
- `db-cleanup` hard-deletes soft-deleted rows after 7 days, but keeps old OneSignal device rows as an audit trail.

### Release order for push changes

1. Deploy the server and run migrations.
2. Set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY`.
3. Publish the app. Each device moves to FCM the next time it opens.
