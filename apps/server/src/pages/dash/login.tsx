import type {GetServerSideProps, InferGetServerSidePropsType} from 'next';
import {AdminLayout} from '../../Components/admin/AdminLayout';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../Components/admin/ui/card';
import {buttonVariants} from '../../Components/admin/ui/button';
import {getAdminAuth0} from '../../server/admin/auth0';
import {
  ADMIN_AUTH_ROUTES,
  googleLoginUrl,
  safeReturnTo,
} from '../../server/admin/routes';
import {findAdminBySub} from '../../server/admin/requireAdmin';

// Login page for the admin dashboard. The same path is also the Auth0
// callback (src/proxy.ts sends requests with ?state= to the SDK instead).

type Props = {
  loginUrl: string;
  error: string | null;
  signedInAs: string | null;
};

const ERROR_TEXT: Record<string, string> = {
  access_denied: 'Sign-in was cancelled or not allowed.',
  missing_state: 'Your sign-in took too long. Please try again.',
  invalid_state: 'Your sign-in took too long. Please try again.',
};

export const getServerSideProps: GetServerSideProps<Props> = async ctx => {
  ctx.res.setHeader('Cache-Control', 'private, no-store');

  const auth0 = getAdminAuth0();
  if (!auth0) return {notFound: true};

  const returnTo = safeReturnTo(ctx.query.returnTo);
  const session = await auth0.getSession(ctx.req);

  if (session && (await findAdminBySub(session.user.sub))) {
    return {redirect: {destination: returnTo, permanent: false}};
  }

  const errorCode =
    typeof ctx.query.error === 'string' ? ctx.query.error : null;
  return {
    props: {
      loginUrl: googleLoginUrl(returnTo),
      error: errorCode
        ? ERROR_TEXT[errorCode] ?? 'Sign-in failed. Please try again.'
        : null,
      // Signed in, but not an admin.
      signedInAs: session ? session.user.email ?? session.user.sub : null,
    },
  };
};

export default function AdminLogin({
  loginUrl,
  error,
  signedInAs,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <AdminLayout title="Sign in">
      <Card className="mx-auto mt-16 max-w-sm overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-primary to-primary-end" />
        <CardHeader className="items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/fa-square-logo.png"
            alt=""
            className="mb-2 h-14 w-14 rounded-xl"
          />
          <CardTitle className="text-xl">Sign in to FireAlert Admin</CardTitle>
          <CardDescription>
            For FireAlert admins only. Use your Plant-for-the-Planet Google
            account.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {signedInAs && (
            <p className="rounded-md border bg-primary-soft px-3 py-2 text-sm">
              {signedInAs} is signed in, but is not a FireAlert admin.{' '}
              <a href={ADMIN_AUTH_ROUTES.logout} className="underline">
                Sign out
              </a>
            </p>
          )}
          {/* Plain <a>: the login route is handled by the proxy, not a page. */}
          <a
            href={loginUrl}
            className={buttonVariants({
              variant: 'default',
              className: 'w-full',
            })}>
            <GoogleIcon />
            Continue with Google
          </a>
          <p className="text-center text-xs text-muted-foreground">
            FireAlert by Plant-for-the-Planet
          </p>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}
