import {prisma} from '../../../server/db';
import {logger, escapeLogfmt} from '../../../server/logger';
import {type NotificationParameters} from '../../../Interfaces/NotificationParameters';
import type Notifier from '../Notifier';
import {NOTIFICATION_METHOD} from '../methodConstants';
import {getWhatsAppProvider} from '../../WhatsApp';
import {handleFailedNotification as genericFailedNotificationHandler} from '../handleFailedNotification';

class WhatsAppNotifier implements Notifier {
  getSupportedMethods(): Array<string> {
    return [NOTIFICATION_METHOD.WHATSAPP];
  }

  async deleteNotificationDisableAndUnverifyWhatsApp(
    destination: string,
    notificationId: string,
  ): Promise<void> {
    try {
      // Delete the notification
      await prisma.notification.delete({
        where: {
          id: notificationId,
        },
      });
      // Unverify and disable the alertMethod
      await prisma.alertMethod.updateMany({
        where: {
          destination: destination,
          method: NOTIFICATION_METHOD.WHATSAPP,
        },
        data: {
          isVerified: false,
          isEnabled: false,
        },
      });
      logger(
        `Notification with ID: ${notificationId} deleted and alertMethod for destination: ${destination} has been unverified and disabled.`,
        'info',
      );
    } catch (error) {
      logger(
        `Database Error: Couldn't modify the alertMethod or delete the notification: ${error}`,
        'error',
      );
    }
  }

  async notify(
    destination: string,
    parameters: NotificationParameters,
  ): Promise<boolean> {
    const provider = getWhatsAppProvider();
    if (!provider.isConfigured()) {
      logger(
        `WhatsApp notifications are disabled: provider "${provider.name}" is not configured`,
        'warn',
      );
      return false;
    }

    const result = await provider.send(destination, parameters);
    if (result.ok) return true;

    const id = parameters.id;
    logger(
      `Failed to send WhatsApp message. provider=${provider.name} reason=${
        result.reason
      } notification=${id ?? 'none'} detail="${escapeLogfmt(result.detail)}"`,
      'error',
    );

    // Verification codes have no notification id. There the user sees the
    // error in the app, and the alert method is not verified yet.
    if (id && result.reason === 'recipient_revoked') {
      await this.deleteNotificationDisableAndUnverifyWhatsApp(destination, id);
    } else if (id && result.reason === 'recipient_unreachable') {
      await this.handleFailedNotification({
        destination,
        method: NOTIFICATION_METHOD.WHATSAPP,
      });
    }
    return false;
  }

  handleFailedNotification = genericFailedNotificationHandler;
}

export default WhatsAppNotifier;
