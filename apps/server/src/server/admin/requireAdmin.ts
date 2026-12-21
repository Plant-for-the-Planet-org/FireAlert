import type {User} from '@prisma/client';
import type {GetServerSidePropsContext, Redirect} from 'next';
import {prisma} from '../db';
import {getAdminAuth0} from './auth0';
import {ADMIN_LOGIN_PAGE} from './routes';

export type AdminViewer = Pick<User, 'id' | 'name' | 'email'>;

type RequireAdminResult =
  | {ok: true; admin: AdminViewer}
  | {ok: false; redirect: Redirect}
  | {ok: false; notFound: true}
  | {ok: false; forbidden: {email: string | null}};

/**
 * Checks the Auth0 web session and that the matching FireAlert user has
 * roles = ROLE_ADMIN. Use it at the top of every admin getServerSideProps.
 */
export async function requireAdmin(
  ctx: GetServerSidePropsContext,
): Promise<RequireAdminResult> {
  const auth0 = getAdminAuth0();
  if (!auth0) return {ok: false, notFound: true};

  const session = await auth0.getSession(ctx.req);
  if (!session) {
    const returnTo = encodeURIComponent(ctx.resolvedUrl || '/admin');
    return {
      ok: false,
      redirect: {
        destination: `${ADMIN_LOGIN_PAGE}?returnTo=${returnTo}`,
        permanent: false,
      },
    };
  }

  const user = await prisma.user.findFirst({
    where: {sub: session.user.sub, deletedAt: null},
    select: {id: true, name: true, email: true, roles: true},
  });

  if (!user || user.roles !== 'ROLE_ADMIN') {
    return {ok: false, forbidden: {email: session.user.email ?? null}};
  }

  return {ok: true, admin: {id: user.id, name: user.name, email: user.email}};
}
