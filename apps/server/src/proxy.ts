import {NextResponse, type NextRequest} from 'next/server';
import {getAdminAuth0} from './server/admin/auth0';
import {ADMIN_AUTH_ROUTES} from './server/admin/routes';

// Mounts the Auth0 routes (/admin/auth/* and the /dash/login callback) and keeps the admin
// session fresh. Only these paths reach the proxy; the public site and the
// mobile API are untouched.
export async function proxy(request: NextRequest) {
  const auth0 = getAdminAuth0();
  if (!auth0) {
    // Admin login is not configured on this deployment: hide the dashboard.
    return new NextResponse('Not found', {status: 404});
  }
  // /dash/login is both the login page and the Auth0 callback. Auth0 always
  // sends ?state= on the callback; without it, let the page render.
  if (
    request.nextUrl.pathname === ADMIN_AUTH_ROUTES.callback &&
    !request.nextUrl.searchParams.has('state')
  ) {
    return NextResponse.next();
  }
  return auth0.middleware(request);
}

export const config = {
  matcher: ['/admin', '/admin/:path*', '/dash/login'],
};
