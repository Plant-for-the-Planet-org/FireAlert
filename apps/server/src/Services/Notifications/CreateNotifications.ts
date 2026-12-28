import {prisma} from '../../server/db';
import {CustomError} from '../../utils/errorHandler';
import {logger} from '../../server/logger';
import {isSiteAlertMethod} from './NotificationRoutingConfig';
import {type TestCreateScope} from './testRun';
import {SiteIncidentReviewStatus} from '@prisma/client';

// Logic in Prisma:
// Initialize an empty array → `notificationDataQueue` -> Queue for holding data required for conditional notification creation
// Initialize an empty object →  `notificationMethodCounter` with type→ `{siteId1: {'sms':number, 'webhook':number, ...}, siteId2: {...}, …}` -> Tracks count of notification methods (email, whatsapp, sms) available for each site
// Initialize an empty array → `processedSiteAlerts` -> Stores IDs of site alerts that have been processed
// Initialize an empty array → `notificationsToBeCreated` -> Holds notifications that are pending creation
// Initialize an empty array → `sitesToBeUpdated`
// Initialize an empty array → `siteAlertsToBeUpdated`

// Run this Prisma Transaction:
// Get all unprocessed alerts, Order them by siteId and eventDate, (eventDate must be oldest first)

// Map a set of unique site IDs from unprocessed alerts

// Process each alert from unprocessedAlerts:
// For each alert:
// Retrieve the 'lastMessageCreated' time and alertMethods for the site associated with the alert
// Check if the siteId of the alert is in the uniqueSiteIdsForNewSiteAlerts set
// If yes, initialize the notificationMethodCounter for this site with the count of each method (email, whatsapp, sms, device, webhook)
// For each alertMethod:
// If the method is verified and enabled, increment its count in the notificationMethodCounter
// Remove the siteId from the set to avoid re-initialization for the same site
// For each verified and enabled alertMethod:
// Create an object containing necessary data for notification creation
// Append this object to the notificationDataQueue
// Add the siteAlertId to the processedSiteAlerts array, marking the alert as processed

// For each notification in the notificationDataQueue:
// Determine if the notification can be created by checking two conditions:
// 1. If the site is 'active', determined by whether the last message was created over 2 hours ago or is null
// 2. If the count for the specific notification method is sufficient (greater than zero) as per notificationMethodCounter
// If both conditions are met:
// Prepare the data object for creating the notification
// Add the notification data to the notificationsToBeCreated array
// Decrement the count for this notification method in notificationMethodCounter
// For methods other than 'device' and 'webhook', if the site hasn't been added to sitesToBeUpdated yet, add it
// This addition implies the site's lastMessageCreated time will be updated, reflecting the most recent notification

// Bulk update sites in `sitesToBeUpdated` as lastMessageCreated = now()
// Bulk update siteAlerts in `processedSiteAlerts` as isProcessed = true
// Bulk create notifications using `notificationsToBeCreated`

type NotificationToBeProcessed = {
  siteAlertId: string;
  siteId: string;
  lastMessageCreated: Date | null;
  alertMethod: string;
  destination: string;
};

type NotificationToBeCreated = {
  siteAlertId: string;
  alertMethod: string;
  destination: string;
  isDelivered: boolean;
};

type ActiveAlertMethodCount = {
  sms: number;
  whatsapp: number;
  email: number;
  [key: string]: number;
};

type AlertMethodData = {
  method: string;
  destination: string;
  isEnabled: boolean;
  isVerified: boolean;
};

type UserAlertMethods = {
  alertMethods: AlertMethodData[];
};

type SiteAlertRelations = {
  lastMessageCreated: Date | null;
  user: UserAlertMethods | null;
};

type UnprocessedSiteAlert = {
  id: string;
  siteId: string;
  site: SiteAlertRelations;
  siteIncident?: {reviewStatus: SiteIncidentReviewStatus} | null;
};

function createNestedChunksForUnprocessedSiteAlerts(
  unprocessedSiteAlerts: UnprocessedSiteAlert[],
  approxChunkSize = 50,
): UnprocessedSiteAlert[][] {
  const chunkedSiteAlertsNestedArray: UnprocessedSiteAlert[][] = [];
  let currentSiteId = unprocessedSiteAlerts[0]?.siteId;
  let nestedIndex = 0;

  unprocessedSiteAlerts.forEach(siteAlert => {
    if (!chunkedSiteAlertsNestedArray[nestedIndex]) {
      chunkedSiteAlertsNestedArray[nestedIndex] = [];
    }

    const currentChunk = chunkedSiteAlertsNestedArray[nestedIndex];
    const isNewSiteId = siteAlert.siteId !== currentSiteId;
    const chunkFull = currentChunk.length >= approxChunkSize;
    const shouldCreateNewChunk = chunkFull && isNewSiteId;

    if (shouldCreateNewChunk) {
      nestedIndex++;
      currentSiteId = siteAlert.siteId;
      chunkedSiteAlertsNestedArray[nestedIndex] = [siteAlert];
    } else {
      currentChunk.push(siteAlert);
    }
  });
  return chunkedSiteAlertsNestedArray;
}

type ProcessSiteAlertChunkResult = {
  processedSiteAlerts: string[];
  notificationCreateData: NotificationToBeCreated[];
  sitesToBeUpdated: string[];
};

function processSiteAlertChunk(
  siteAlertChunk: UnprocessedSiteAlert[],
  skippedByMethod: Record<string, number>,
): ProcessSiteAlertChunkResult {
  const notificationDataQueue: NotificationToBeProcessed[] = [];
  // [email, whatsapp, and sms] method have one count for each unique alertMethod,
  // notificationMethodCounter keeps count for eligible notifications for each alertMethod method
  const notificationMethodCounter: Record<string, ActiveAlertMethodCount> = {};
  const processedSiteAlerts: string[] = [];
  const notificationsToBeCreated: NotificationToBeCreated[] = [];
  const sitesToBeUpdated: string[] = [];

  // Create a set of unique site IDs from unprocessed alerts
  const uniqueSiteIdsForNewSiteAlerts = new Set(
    siteAlertChunk.map(alert => alert.siteId),
  );

  // Process each siteAlert, and add to notificationQueue
  for (const siteAlert of siteAlertChunk) {
    const lastMessageCreated = siteAlert.site.lastMessageCreated;
    const alertMethods = siteAlert.site.user?.alertMethods ?? [];
    const siteId = siteAlert.siteId;

    // Initialize or update notificationMethodCounter for each unique site
    if (uniqueSiteIdsForNewSiteAlerts.has(siteId)) {
      // Initialize notificationMethodCounter for this site
      notificationMethodCounter[siteId] = {
        sms: 0,
        whatsapp: 0,
        email: 0,
        device: Infinity,
        webhook: Infinity,
      };
      alertMethods.forEach(method => {
        if (
          method.isVerified &&
          method.isEnabled &&
          isSiteAlertMethod(method.method)
        ) {
          notificationMethodCounter[siteId][method.method] += 1; // Increment the count of each method
        }
      });
      // Remove the siteId from the set
      uniqueSiteIdsForNewSiteAlerts.delete(siteId);
    }

    const stopAlerts =
      siteAlert.siteIncident?.reviewStatus ===
      SiteIncidentReviewStatus.STOP_ALERTS;

    logger(
      `SiteAlert ${siteAlert.id}: siteId=${siteAlert.siteId}, alertMethods=${alertMethods.length}, stopAlerts=${stopAlerts}, reviewStatus=${siteAlert.siteIncident?.reviewStatus ?? 'none'}`,
      'debug',
    );

    if (stopAlerts) {
      if (alertMethods && alertMethods.length > 0) {
        alertMethods.forEach(alertMethod => {
          if (
            alertMethod.isVerified &&
            alertMethod.isEnabled &&
            isSiteAlertMethod(alertMethod.method)
          ) {
            skippedByMethod[alertMethod.method] =
              (skippedByMethod[alertMethod.method] || 0) + 1;
          }
        });
      }
      processedSiteAlerts.push(siteAlert.id);
      continue;
    }

    if (alertMethods && alertMethods.length > 0) {
      alertMethods.forEach(alertMethod => {
        const eligible =
          alertMethod.isVerified &&
          alertMethod.isEnabled &&
          isSiteAlertMethod(alertMethod.method);
        logger(
          `  alertMethod ${alertMethod.method}: isVerified=${alertMethod.isVerified}, isEnabled=${alertMethod.isEnabled}, isSiteAlertMethod=${isSiteAlertMethod(alertMethod.method)} → eligible=${eligible}`,
          'debug',
        );
        if (eligible) {
          notificationDataQueue.push({
            siteAlertId: siteAlert.id,
            siteId: siteAlert.siteId,
            lastMessageCreated,
            alertMethod: alertMethod.method,
            destination: alertMethod.destination,
          });
        }
      });
    } else {
      logger(`SiteAlert ${siteAlert.id}: no alertMethods found`, 'debug');
    }
    processedSiteAlerts.push(siteAlert.id);
  }

  logger(`Notification queue has ${notificationDataQueue.length} entries`, 'debug');

  // Create notifications based on conditions
  for (const notification of notificationDataQueue) {
    const siteId = notification.siteId;
    const method = notification.alertMethod;

    // For SiteAlert methods (device, webhook), always create notifications (no rate limiting)
    const canCreateNotification = true;

    if (canCreateNotification) {
      // Prepare createNotificationData object
      const createNotificationData: NotificationToBeCreated = {
        siteAlertId: notification.siteAlertId,
        alertMethod: method,
        destination: notification.destination,
        isDelivered: false,
      };

      // Add to notificationsToBeCreated array
      notificationsToBeCreated.push(createNotificationData);

      // Decrement the method count (for consistency, though not used for rate limiting)
      notificationMethodCounter[siteId][method] -= 1;

      // Note: We don't update lastMessageCreated for SiteAlert methods as they are real-time
    }
  }
  const notificationCreateData = notificationsToBeCreated.map(n => ({
    siteAlertId: n.siteAlertId,
    alertMethod: n.alertMethod,
    destination: n.destination,
    isDelivered: false,
  }));
  return {
    processedSiteAlerts,
    notificationCreateData,
    sitesToBeUpdated,
  };
}

//For all siteAlerts
// Create notifications for [webhook, device]
// We check if alerts happen within a certain time
// If true
// Only create notifications for [email, whatsapp, sms]
// Mark the alert as processed

const createNotifications = async (scope?: TestCreateScope) => {
  // Soft-deleted rows (e.g. replaced OneSignal devices) get no alerts.
  const methodWhere = {
    deletedAt: null,
    ...(scope && {userId: {in: scope.userIds}}),
  };
  let totalNotificationsCreated = 0;
  const skippedByMethod: Record<string, number> = {
    device: 0,
    webhook: 0,
  };
  try {
    logger(
      'Starting CreateNotifications for SiteAlert methods (device, webhook) only',
      'info',
    );

    //Get all unprocessed alerts
    const unprocessedAlerts = await prisma.siteAlert.findMany({
      where: {
        ...(scope && {id: {in: scope.ids}}),
        isProcessed: false,
        deletedAt: null,
        eventDate: {
          gte: new Date(new Date().getTime() - 24 * 60 * 60 * 1000), // Alerts from the last 24 hours
        },
      },
      select: {
        id: true,
        siteId: true,
        siteIncident: {
          select: {
            reviewStatus: true,
          },
        },
        site: {
          select: {
            lastMessageCreated: true,
            user: {
              select: {
                alertMethods: {
                  where: methodWhere,
                  select: {
                    method: true,
                    destination: true,
                    isEnabled: true,
                    isVerified: true,
                  },
                },
              },
            },
            siteRelations: {
              select: {
                user: {
                  select: {
                    alertMethods: {
                      where: methodWhere,
                      select: {
                        method: true,
                        destination: true,
                        isEnabled: true,
                        isVerified: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{siteId: 'asc'}, {eventDate: 'asc'}],
    });

    logger(`Found ${unprocessedAlerts.length} unprocessed SiteAlerts`, 'debug');

    const processedAlerts = unprocessedAlerts.map(el => {
      if (!el.site.user) {
        // site.user would be null for protected-sites
        // siteRelation may have multiple user, flatmap all user's alertMethods & adding to user.alertMethods so further functionality can detect further
        const flatMapped = el.site.siteRelations.flatMap(
          sr => sr.user.alertMethods,
        );
        logger(
          `SiteAlert ${el.id}: protected site — flatmapped ${flatMapped.length} alertMethods from ${el.site.siteRelations.length} siteRelations`,
          'debug',
        );
        return {
          ...el,
          site: {
            ...el.site,
            user: {alertMethods: flatMapped},
          },
        };
      }
      logger(
        `SiteAlert ${el.id}: site ${el.siteId} has ${el.site.user.alertMethods.length} alertMethods`,
        'debug',
      );
      return el;
    });

    const siteAlertsInChunks = createNestedChunksForUnprocessedSiteAlerts(
      processedAlerts,
      30,
    );
    for (const siteAlertChunk of siteAlertsInChunks) {
      const {processedSiteAlerts, notificationCreateData, sitesToBeUpdated} =
        processSiteAlertChunk(siteAlertChunk, skippedByMethod);
      await prisma.$transaction(async prisma => {
        await prisma.siteAlert.updateMany({
          where: {id: {in: processedSiteAlerts}},
          data: {isProcessed: true},
        });
        await prisma.notification.createMany({
          data: notificationCreateData,
        });
        // Note: We don't update lastMessageCreated for SiteAlert methods as they are real-time notifications
        // and should not be rate limited
      });
      totalNotificationsCreated =
        totalNotificationsCreated + notificationCreateData.length;
    }
  } catch (error) {
    const {status, message} = error as {status: number; message: string};
    CustomError.throw(status, message, 'GeneralError', true);
  }
  logger(
    `CreateNotifications completed. Created ${totalNotificationsCreated} SiteAlert notifications (device, webhook methods only)`,
    'info',
  );
  const totalSkipped = skippedByMethod.device + skippedByMethod.webhook;
  logger(
    `CreateNotifications: Skipped ${totalSkipped} notifications due to STOP_ALERTS (device=${skippedByMethod.device}, webhook=${skippedByMethod.webhook})`,
    'info',
  );
  return totalNotificationsCreated;
};

export default createNotifications;
