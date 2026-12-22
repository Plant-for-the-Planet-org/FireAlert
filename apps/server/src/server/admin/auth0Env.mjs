// One place that maps the Auth0 web env vars to their values.
// Used by src/env.mjs (validation) and src/server/admin/config.ts (runtime,
// also inside src/proxy.ts), so the names and fallbacks never drift apart.
//
// All names are server-only (no NEXT_PUBLIC_ prefix), so Next.js never puts
// them in the browser bundle. The new name is read first; the old
// NextAuth-era name is a fallback, so existing deployments keep working
// until their env is renamed. Only keys fall back, never the base URL: an
// old NEXTAUTH_URL pointing at production would send preview logins there.

/** New name -> old name it falls back to. */
export const AUTH0_WEB_ENV_FALLBACKS = /** @type {const} */ ({
  AUTH0_WEB_CLIENT_ID: 'NEXT_AUTH0_CLIENT_ID',
  AUTH0_WEB_CLIENT_SECRET: 'NEXT_AUTH0_CLIENT_SECRET',
  AUTH0_SESSION_SECRET: 'NEXTAUTH_SECRET',
});

/**
 * @param {Record<string, string | undefined>} source usually process.env
 */
export function resolveAuth0WebEnv(source) {
  /** @param {string | undefined} value */
  const clean = value => (value && value.trim() ? value.trim() : undefined);
  /** @param {keyof typeof AUTH0_WEB_ENV_FALLBACKS} name */
  const withFallback = name =>
    clean(source[name]) ?? clean(source[AUTH0_WEB_ENV_FALLBACKS[name]]);

  return {
    AUTH0_DOMAIN: clean(source.AUTH0_DOMAIN),
    AUTH0_ISSUER: clean(source.AUTH0_ISSUER),
    AUTH0_WEB_CLIENT_ID: withFallback('AUTH0_WEB_CLIENT_ID'),
    AUTH0_WEB_CLIENT_SECRET: withFallback('AUTH0_WEB_CLIENT_SECRET'),
    AUTH0_SESSION_SECRET: withFallback('AUTH0_SESSION_SECRET'),
    APP_BASE_URL: clean(source.APP_BASE_URL),
  };
}
