import type {GetServerSideProps, GetServerSidePropsContext} from 'next';
import {fireTestsEnabled} from './fireTests';
import {requireAdmin} from './requireAdmin';
import {SIDEBAR_COOKIE} from './sidebar';

export type AdminPageProps<T> =
  | {
      kind: 'ok';
      email: string;
      fireTests: boolean;
      sidebarHidden: boolean;
      data: T;
    }
  | {kind: 'forbidden'; email: string | null};

/**
 * getServerSideProps for an admin page: checks the admin session first, then
 * runs `load`. Return null from `load` for a 404.
 */
export function adminPage<T>(
  load: (ctx: GetServerSidePropsContext) => Promise<T | null>,
): GetServerSideProps<AdminPageProps<T>> {
  return async ctx => {
    ctx.res.setHeader('Cache-Control', 'private, no-store');

    const auth = await requireAdmin(ctx);
    if (!auth.ok) {
      if ('redirect' in auth) return {redirect: auth.redirect};
      if ('notFound' in auth) return {notFound: true};
      ctx.res.statusCode = 403;
      return {props: {kind: 'forbidden', email: auth.forbidden.email}};
    }

    const data = await load(ctx);
    if (data === null) return {notFound: true};
    return {
      props: {
        kind: 'ok',
        email: auth.admin.email,
        fireTests: fireTestsEnabled(),
        sidebarHidden: ctx.req.cookies[SIDEBAR_COOKIE] === 'hidden',
        data,
      },
    };
  };
}
