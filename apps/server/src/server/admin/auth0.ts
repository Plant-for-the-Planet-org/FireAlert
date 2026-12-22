import {Auth0Client} from '@auth0/nextjs-auth0/server';
import {NextResponse} from 'next/server';
import {readAuth0WebConfig} from './config';
import {
  ADMIN_AUTH_ROUTES,
  ADMIN_HOME,
  ADMIN_LOGIN_PAGE,
  safeReturnTo,
} from './routes';

// Web login for the admin dashboard. It reuses the existing FireAlert web
// application in Auth0 (the one the old NextAuth setup used), so no new
// Auth0 app is needed. Same tenant as the mobile app, so `session.user.sub`
// matches `User.sub` in our database.

export const isAdminAuthConfigured = () => readAuth0WebConfig() !== null;

// On success go back to the admin page the user asked for. On failure
// (cancelled Google login, expired state) show the login page with a short
// error code instead of the SDK's plain 500 text.
function callbackResponse(
  error: {code?: string} | null,
  base: string | undefined,
  returnTo: string | undefined,
): NextResponse {
  if (!base) {
    return new NextResponse('Sign-in failed. Please try again.', {
      status: error ? 400 : 500,
    });
  }
  if (error) {
    const url = new URL(ADMIN_LOGIN_PAGE, base);
    url.searchParams.set('error', error.code ?? 'callback_error');
    return NextResponse.redirect(url);
  }
  return NextResponse.redirect(new URL(safeReturnTo(returnTo), base));
}

let client: Auth0Client | null = null;

/** Returns null when the Auth0 web client settings are missing. */
export const getAdminAuth0 = (): Auth0Client | null => {
  const config = readAuth0WebConfig();
  if (!config) return null;
  if (!client) {
    client = new Auth0Client({
      domain: config.domain,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      secret: config.sessionSecret,
      // Falls back to the request host when not set.
      appBaseUrl: config.appBaseUrl,
      signInReturnToPath: ADMIN_HOME,
      routes: ADMIN_AUTH_ROUTES,
      // The dashboard renders on the server and never needs the user's Auth0
      // access token in the browser, so do not expose it.
      enableAccessTokenEndpoint: false,
      authorizationParameters: {scope: 'openid profile email'},
      session: {
        rolling: true,
        inactivityDuration: 60 * 60 * 8, // 8 hours
        absoluteDuration: 60 * 60 * 24, // 1 day
        cookie: {name: '__firealert_admin_session'},
      },
      onCallback: (error, ctx) =>
        Promise.resolve(
          callbackResponse(
            error,
            ctx.appBaseUrl ?? config.appBaseUrl,
            ctx.returnTo,
          ),
        ),
    });
  }
  return client;
};
