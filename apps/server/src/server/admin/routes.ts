// Kept in its own file so client components can import it without
// pulling in the server-only Auth0 SDK.
export const ADMIN_AUTH_ROUTES = {
  login: '/admin/auth/login',
  logout: '/admin/auth/logout',
  // Matches "Allowed Callback URLs" in the Auth0 app (<base>/dash/login).
  // The same path also shows the login page when there is no ?state=.
  callback: '/dash/login',
  profile: '/admin/auth/profile',
  backChannelLogout: '/admin/auth/backchannel-logout',
} as const;

/**
 * The page admins land on when they are not signed in. It lives under /dash
 * (not /admin) because /dash/login is the callback URL already allowed in
 * the Auth0 app, and the same path serves as the login page.
 */
export const ADMIN_LOGIN_PAGE = ADMIN_AUTH_ROUTES.callback;
export const ADMIN_HOME = '/admin';

/**
 * Auth0 connection for Google login. This tenant uses a Google Workspace
 * ("G Suite") connection for Plant-for-the-Planet accounts, not the generic
 * google-oauth2 social connection (which is not enabled for this app).
 */
export const GOOGLE_CONNECTION = 'plant-for-the-planet-org';

/** Only allow same-site paths like /admin/x, never //evil.com or full URLs. */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string') return ADMIN_HOME;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\'))
    return ADMIN_HOME;
  return value;
}

export function googleLoginUrl(returnTo: string): string {
  const params = new URLSearchParams({
    connection: GOOGLE_CONNECTION,
    returnTo: safeReturnTo(returnTo),
  });
  return `${ADMIN_AUTH_ROUTES.login}?${params.toString()}`;
}
