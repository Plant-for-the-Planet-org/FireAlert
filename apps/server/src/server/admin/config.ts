// Server-only Auth0 web settings. Nothing here has a NEXT_PUBLIC_ prefix, so
// Next.js never puts these values in the browser bundle.
//
// The new names are read first. The old NextAuth-era names still work as a
// fallback, so existing deployments keep running until their env is renamed:
//   AUTH0_WEB_CLIENT_ID      <- NEXT_AUTH0_CLIENT_ID
//   AUTH0_WEB_CLIENT_SECRET  <- NEXT_AUTH0_CLIENT_SECRET
//   AUTH0_SESSION_SECRET     <- NEXTAUTH_SECRET
//   APP_BASE_URL             <- NEXTAUTH_URL
//
// This reads process.env directly (not env.mjs) because it also runs inside
// src/proxy.ts, where the full env validation is not needed.

export interface Auth0WebConfig {
  /** Hostname only, e.g. accounts.plant-for-the-planet.org */
  domain: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  appBaseUrl?: string;
}

const pick = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
};

const toHostname = (domain: string) =>
  domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');

const validUrl = (value: string | undefined) => {
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined; // Bad value: let the SDK infer the URL from the request.
  }
};

export function readAuth0WebConfig(): Auth0WebConfig | null {
  const domain = pick('AUTH0_DOMAIN');
  const clientId = pick('AUTH0_WEB_CLIENT_ID', 'NEXT_AUTH0_CLIENT_ID');
  const clientSecret = pick(
    'AUTH0_WEB_CLIENT_SECRET',
    'NEXT_AUTH0_CLIENT_SECRET',
  );
  const sessionSecret = pick('AUTH0_SESSION_SECRET', 'NEXTAUTH_SECRET');
  if (!domain || !clientId || !clientSecret || !sessionSecret) return null;
  // Too weak to protect the session cookie: keep the dashboard off.
  if (sessionSecret.length < 32) return null;
  return {
    domain: toHostname(domain),
    clientId,
    clientSecret,
    sessionSecret,
    appBaseUrl: validUrl(pick('APP_BASE_URL', 'NEXTAUTH_URL')),
  };
}
