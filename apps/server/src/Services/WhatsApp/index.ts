import {env} from '../../env.mjs';
import {OpenWaProvider} from './OpenWaProvider';
import {WebhookProvider} from './WebhookProvider';
import type {WhatsAppProvider} from './WhatsAppProvider';

/** The gateway picked with WHATSAPP_PROVIDER. */
export function getWhatsAppProvider(): WhatsAppProvider {
  switch (env.WHATSAPP_PROVIDER) {
    case 'openwa':
      return new OpenWaProvider({
        baseUrl: env.OPENWA_BASE_URL,
        apiKey: env.OPENWA_API_KEY,
        sessionId: env.OPENWA_SESSION_ID,
      });
    case 'webhook':
      return new WebhookProvider({
        url: env.WHATSAPP_ENDPOINT_URL,
        token: env.WHATSAPP_ENDPOINT_AUTH_TOKEN,
      });
  }
}
