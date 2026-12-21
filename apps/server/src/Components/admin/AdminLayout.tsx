import Head from 'next/head';
import type {ReactNode} from 'react';
import {ADMIN_AUTH_ROUTES} from '../../server/admin/routes';

interface Props {
  title: string;
  email?: string | null;
  children: ReactNode;
}

export function AdminLayout({title, email, children}: Props) {
  return (
    <>
      <Head>
        <title>{`${title} · FireAlert Admin`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div id="admin-root">
        <header className="border-b bg-background">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-6">
            <div className="flex items-center gap-3">
              <span className="font-semibold">FireAlert Admin</span>
              <span className="text-muted-foreground">/</span>
              <span className="text-muted-foreground">{title}</span>
            </div>
            {email !== undefined && (
              <div className="flex items-center gap-4 text-sm">
                {email && (
                  <span className="text-muted-foreground">{email}</span>
                )}
                {/* Plain <a>: the logout route is handled by the proxy, not a page. */}
                <a
                  href={ADMIN_AUTH_ROUTES.logout}
                  className="font-medium underline-offset-4 hover:underline">
                  Log out
                </a>
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
      </div>
    </>
  );
}
