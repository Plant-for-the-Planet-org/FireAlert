import type {NotificationParameters} from '../../Interfaces/NotificationParameters';

/**
 * Why a message was not sent. The notifier decides what to do from this, so a
 * provider must never blame the user for a fault of the gateway.
 */
export type WhatsAppFailure =
  // Our side: wrong key, session offline, timeout. The user's number is fine.
  | 'gateway_error'
  // This number cannot get the message, e.g. it has no WhatsApp account.
  | 'recipient_unreachable'
  // The provider no longer accepts this number. The user must verify again.
  | 'recipient_revoked';

export type WhatsAppSendResult =
  | {ok: true; messageId?: string}
  | {ok: false; reason: WhatsAppFailure; detail: string};

/**
 * One WhatsApp gateway. To switch gateway, add a class that implements this,
 * then add it to `getWhatsAppProvider` and to WHATSAPP_PROVIDER in env.mjs.
 */
export interface WhatsAppProvider {
  readonly name: string;
  /** ISO2 codes of countries this provider cannot deliver to. */
  readonly restrictedCountries: readonly string[];
  /** False when an environment variable is missing. */
  isConfigured(): boolean;
  /**
   * Sends one message to an E.164 number. `parameters` keeps its structure
   * (otp, alert, siteName), because paid providers fill approved templates
   * with it. Plain text providers can use `message`. Must not throw.
   */
  send(
    to: string,
    parameters: NotificationParameters,
  ): Promise<WhatsAppSendResult>;
}
