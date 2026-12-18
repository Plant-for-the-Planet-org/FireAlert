---
title: Fire Incidents
description: How single fire alerts are grouped into incidents, and how incidents start, merge and end.
order: 5
---

# Fire Incidents

One fire can create dozens of detections over a few hours. A **SiteIncident** groups those `SiteAlert` rows, so a user gets one message when a fire starts and one when it ends.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Active: first alert on a site
  Active --> Active: nearby alert joins
  Active --> Closed: no new alerts for INCIDENT_RESOLUTION_HOURS
  Closed --> [*]
```

- **Start**: an alert with no nearby active incident creates a new one. `startSiteAlertId` and `latestSiteAlertId` point to it.
- **Grow**: a later alert close enough joins the incident. `latestSiteAlertId` moves forward and a new centre is added to `metadata.centres`.
- **End**: after `INCIDENT_RESOLUTION_HOURS` (default 6) with no new alerts, the incident gets `isActive=false`, an `endedAt` time, and `isProcessed=false` so the end message is sent.

## Which incident does an alert join?

This is done by `SiteIncidentProximityService`:

1. Find the active incidents on the same site.
2. Measure the distance from the alert to each incident centre.
3. If one is within `INCIDENT_PROXIMITY_KM` (default 2 km), join the closest one.
4. If none is close, start a new incident.

Each incident keeps its centres over time:

```json
{ "centres": [{ "latitude": 0, "longitude": 0, "at": "2026-01-01T00:00:00Z" }] }
```

### Merging

If a new alert is close to **two or more** active incidents, the fires have likely joined. A new child incident is created for the alert, and each parent gets `relatedIncidentId` set to the child. These merged incidents send their own `MERGE_START` and `MERGE_END` messages. If any parent had alerts stopped, the child does too.

## Stop alerts

Each incident has a `reviewStatus`: `TO_REVIEW` (default) or `STOP_ALERTS`. When a user sets `STOP_ALERTS`, no more incident or per-alert notifications are created for it. The incident is still tracked.

## Where it runs

The `site-incident-manager` CRON does the work:

1. Link every `SiteAlert` that has no incident yet, in batches.
2. Close incidents that have been quiet for too long.

Code lives in `apps/server/src/Services/SiteIncident/`:

| File | Job |
| :--- | :-- |
| `SiteIncidentService.ts` | Entry point. Processes alerts and closes quiet incidents. |
| `SiteIncidentProximityService.ts` | Finds the best incident, merges, keeps centres. |
| `SiteIncidentRepository.ts` | All database access. |
| `IncidentResolver.ts` | Decides which incidents to close. |

## API

tRPC router `siteIncident` (`apps/server/src/server/api/routers/siteIncident.ts`):

| Procedure | Access | Use |
| :-------- | :----- | :-- |
| `getIncidentPublic` | public | Incident with its alerts, for the web page and app |
| `getRelatedIncidentsPublic` | public | The merge chain of an incident |
| `getIncident` | signed in | Full incident for the owner |
| `getActiveIncidents` | signed in | Active incidents on a site |
| `getIncidentHistory` | signed in | Past incidents on a site |
| `updateIncidentReviewStatus` | signed in | Set `TO_REVIEW` or `STOP_ALERTS` |
| `closeIncident` | signed in | Close an incident by hand |

## Where users see it

- **Web**: `/incident/[incidentId]` shows a map of all detections, the incident circle and a timeline.
- **App**: tapping an alert on the home map loads its incident and shows a summary card and circle.

## Settings

| Variable | Default | Meaning |
| :------- | :------ | :------ |
| `INCIDENT_RESOLUTION_HOURS` | `6` | Quiet hours before an incident closes |
| `INCIDENT_PROXIMITY_KM` | `2` | Max distance for an alert to join an incident |

## Troubleshooting

- **No incidents are created**: check that `site-incident-manager` runs, and look for validation errors in its logs.
- **Incidents never close**: check `INCIDENT_RESOLUTION_HOURS` and that the CRON runs after new alerts come in.
- **Too many incidents for one fire**: `INCIDENT_PROXIMITY_KM` may be too small for that area.
