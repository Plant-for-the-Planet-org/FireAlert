import {Role, type User} from '@prisma/client';
import type {GetServerSidePropsContext, NextApiRequest, Redirect} from 'next';
import {prisma} from '../db';
import {getAdminAuth0} from './auth0';
import {ADMIN_HOME, ADMIN_LOGIN_PAGE} from './routes';

export type AdminViewer = Pick<User, 'id' | 'name' | 'email'>;

/**
 * The FireAlert admin for an Auth0 user id (`sub`), or null when the user
 * does not exist, is deleted, or is not ROLE_ADMIN.
 */
export async function findAdminBySub(sub: string): Promise<AdminViewer | null> {
  const user = await prisma.user.findFirst({
    where: {sub, deletedAt: null, roles: Role.ROLE_ADMIN},
    select: {id: true, name: true, email: true},
  });
  return user;
}

type RequireAdminResult =
  | {ok: true; admin: AdminViewer}
  | {ok: false; redirect: Redirect}
  | {ok: false; notFound: true}
  | {ok: false; forbidden: {email: string | null}};

/** The admin of an API request under /api/admin, or null. */
export async function getApiAdmin(
  req: NextApiRequest,
): Promise<AdminViewer | null> {
  const session = await getAdminAuth0()?.getSession(req);
  return session ? findAdminBySub(session.user.sub) : null;
}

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
    const returnTo = encodeURIComponent(ctx.resolvedUrl || ADMIN_HOME);
    return {
      ok: false,
      redirect: {
        destination: `${ADMIN_LOGIN_PAGE}?returnTo=${returnTo}`,
        permanent: false,
      },
    };
  }

  const admin = await findAdminBySub(session.user.sub);
  if (!admin) {
    return {ok: false, forbidden: {email: session.user.email ?? null}};
  }

  return {ok: true, admin};
}
