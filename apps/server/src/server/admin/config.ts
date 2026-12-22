// Runtime Auth0 web settings for the admin dashboard. Env names and their
// fallbacks come from ./auth0Env.mjs, the same source src/env.mjs validates.
// This reads process.env through that helper (not the validated env object)
// because it also runs inside src/proxy.ts.

import {logger} from '../logger';
import {resolveAuth0WebEnv} from './auth0Env.mjs';

export interface Auth0WebConfig {
  /** Hostname only, e.g. accounts.plant-for-the-planet.org */
  domain: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  /** Origin only. Undefined means the SDK takes it from the request. */
  appBaseUrl?: string;
}

const MIN_SESSION_SECRET_LENGTH = 32;

const toHostname = (domain: string) =>
  domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');

const toOrigin = (value: string) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

// Log each config problem once per server process, not on every request.
const warned = new Set<string>();
const warnOnce = (message: string) => {
  if (warned.has(message)) return;
  warned.add(message);
  logger(`[admin-auth] ${message}`, 'warn');
};

/** Returns null (dashboard off, /admin is 404) when the config is unusable. */
export function readAuth0WebConfig(): Auth0WebConfig | null {
  const env = resolveAuth0WebEnv(process.env);
  const domain = env.AUTH0_DOMAIN;
  const clientId = env.AUTH0_WEB_CLIENT_ID;
  const clientSecret = env.AUTH0_WEB_CLIENT_SECRET;
  const sessionSecret = env.AUTH0_SESSION_SECRET;

  if (!domain || !clientId || !clientSecret || !sessionSecret) {
    warnOnce(
      'Admin dashboard is off: AUTH0_DOMAIN, AUTH0_WEB_CLIENT_ID, AUTH0_WEB_CLIENT_SECRET and AUTH0_SESSION_SECRET (or their old names) are needed.',
    );
    return null;
  }
  if (sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
    warnOnce(
      `Admin dashboard is off: AUTH0_SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters.`,
    );
    return null;
  }

  let appBaseUrl: string | undefined;
  if (env.APP_BASE_URL) {
    const origin = toOrigin(env.APP_BASE_URL);
    if (!origin) {
      // Passing nothing here would not help: the SDK reads APP_BASE_URL from
      // process.env itself and would fail on every admin request.
      warnOnce('Admin dashboard is off: APP_BASE_URL is not a valid URL.');
      return null;
    }
    appBaseUrl = origin;
  }

  return {
    domain: toHostname(domain),
    clientId,
    clientSecret,
    sessionSecret,
    appBaseUrl,
  };
}
