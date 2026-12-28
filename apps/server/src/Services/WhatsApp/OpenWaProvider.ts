import type {NotificationParameters} from '../../Interfaces/NotificationParameters';
import type {WhatsAppProvider, WhatsAppSendResult} from './WhatsAppProvider';

// Keep imports in this file type-only: `yarn server test` runs it in plain Node.

interface OpenWaConfig {
  baseUrl?: string;
  apiKey?: string;
  sessionId?: string;
  timeoutMs?: number;
}

type OpenWaResponse =
  | {ok: true; body: Record<string, unknown>}
  | {ok: false; detail: string};

/**
 * OpenWA, a self-hosted gateway that drives a linked WhatsApp account.
 * https://github.com/rmyndharis/OpenWA
 */
export class OpenWaProvider implements WhatsAppProvider {
  readonly name = 'openwa';
  readonly restrictedCountries = [];
  private readonly config: OpenWaConfig;

  constructor(config: OpenWaConfig) {
    this.config = config;
  }

  isConfigured(): boolean {
    const {baseUrl, apiKey, sessionId} = this.config;
    return Boolean(baseUrl && apiKey && sessionId);
  }

  async send(
    to: string,
    parameters: NotificationParameters,
  ): Promise<WhatsAppSendResult> {
    const digits = to.replace(/\D/g, '');

    // The chat id can differ from the phone number (e.g. in Brazil and
    // Mexico), so ask WhatsApp for it instead of building it from the digits.
    const check = await this.request('GET', `contacts/check/${digits}`);
    if (!check.ok) {
      return {ok: false, reason: 'gateway_error', detail: check.detail};
    }
    if (check.body.exists === false) {
      return {
        ok: false,
        reason: 'recipient_unreachable',
        detail: 'The number has no WhatsApp account',
      };
    }
    const {whatsappId} = check.body;
    const chatId =
      typeof whatsappId === 'string' ? whatsappId : `${digits}@c.us`;

    const sent = await this.request(
      'POST',
      'messages/send-text',
      {chatId, text: toText(parameters)},
      // Two sender runs that pick the same notification then send it once.
      parameters.id,
    );
    if (!sent.ok) {
      return {ok: false, reason: 'gateway_error', detail: sent.detail};
    }
    const {messageId} = sent.body;
    return {
      ok: true,
      messageId: typeof messageId === 'string' ? messageId : undefined,
    };
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
    idempotencyKey?: string,
  ): Promise<OpenWaResponse> {
    const {baseUrl = '', apiKey = '', sessionId = ''} = this.config;
    const root = baseUrl.replace(/\/+$/, '');
    const session = encodeURIComponent(sessionId);
    try {
      const response = await fetch(`${root}/api/sessions/${session}/${path}`, {
        method,
        headers: {
          'X-API-Key': apiKey,
          ...(body && {'Content-Type': 'application/json'}),
          ...(idempotencyKey && {'Idempotency-Key': idempotencyKey}),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(this.config.timeoutMs ?? 15000),
      });
      const text = await response.text();
      if (!response.ok) {
        return {
          ok: false,
          detail: `HTTP ${response.status} ${text.slice(0, 300)}`,
        };
      }
      return {ok: true, body: JSON.parse(text) as Record<string, unknown>};
    } catch (error) {
      return {
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

function toText({
  authenticationMessage,
  otp,
  message = '',
  url,
}: NotificationParameters): string {
  if (authenticationMessage && otp) {
    return `*${otp}* is your FireAlert code. It is valid for 30 minutes. Do not share it.`;
  }
  // Incident messages already contain their link.
  return url && !message.includes(url) ? `${message}\n\n${url}` : message;
}
