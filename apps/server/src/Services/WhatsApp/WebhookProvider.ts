import type {NotificationParameters} from '../../Interfaces/NotificationParameters';
import type {WhatsAppProvider, WhatsAppSendResult} from './WhatsAppProvider';

interface WebhookConfig {
  url?: string;
  token?: string;
}

/**
 * The original setup: posts the raw notification to our own WhatsApp endpoint,
 * which builds the message.
 */
export class WebhookProvider implements WhatsAppProvider {
  readonly name = 'webhook';
  // Meta's API change in India affects delivery there.
  readonly restrictedCountries = ['IN'];
  private readonly config: WebhookConfig;

  constructor(config: WebhookConfig) {
    this.config = config;
  }

  isConfigured(): boolean {
    return Boolean(this.config.url && this.config.token);
  }

  async send(
    to: string,
    parameters: NotificationParameters,
  ): Promise<WhatsAppSendResult> {
    const {url = '', token = ''} = this.config;
    try {
      const response = await fetch(`${url}?whatsAppId=${to}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-token-api': token},
        body: JSON.stringify(parameters),
      });
      if (response.ok) return {ok: true};
      return {
        ok: false,
        // This endpoint answers 401, 403 and 404 for a number it does not know.
        reason: [401, 403, 404].includes(response.status)
          ? 'recipient_revoked'
          : 'gateway_error',
        detail: `HTTP ${response.status} ${response.statusText}`,
      };
    } catch (error) {
      return {
        ok: false,
        reason: 'gateway_error',
        detail: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
