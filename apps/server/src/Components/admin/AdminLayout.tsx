import {
  Activity,
  Bell,
  Flame,
  LogOut,
  Satellite,
  Search,
  Siren,
  Users,
} from 'lucide-react';
import Head from 'next/head';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useEffect, useRef, type ReactNode} from 'react';
import {ADMIN_AUTH_ROUTES} from '../../server/admin/routes';
import {cn} from './lib/utils';

const NAV = [
  {items: [{href: '/admin', label: 'Overview', icon: Activity}]},
  {
    title: 'Fire activity',
    items: [
      {href: '/admin/alerts', label: 'Fire alerts', icon: Siren},
      {href: '/admin/incidents', label: 'Fire incidents', icon: Flame},
    ],
  },
  {
    title: 'System health',
    items: [
      {href: '/admin/providers', label: 'Data providers', icon: Satellite},
      {href: '/admin/notifications', label: 'Notifications', icon: Bell},
    ],
  },
  {
    title: 'People',
    items: [
      {href: '/admin/usage', label: 'Users and sites', icon: Users},
      {href: '/admin/search', label: 'Look up', icon: Search},
    ],
  },
];

interface Props {
  title: string;
  /** Signed-in admin. Leave out on the login page to hide the navigation. */
  email?: string | null;
  children: ReactNode;
}

export function AdminLayout({title, email, children}: Props) {
  const {pathname, asPath} = useRouter();
  // The content scrolls on its own on large screens, so Next.js cannot reset it.
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    content.current?.scrollTo(0, 0);
  }, [asPath]);
  // Detail pages belong to the look up section.
  const current = /\/(users|sites)\//.test(pathname)
    ? '/admin/search'
    : pathname;

  return (
    <>
      <Head>
        <title>{`${title} · FireAlert Admin`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="icon" href="/fa-square-logo.png" />
      </Head>
      <div id="admin-root">
        {email === undefined ? (
          <main className="px-6 py-8">{children}</main>
        ) : (
          <div className="lg:grid lg:h-screen lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
            <aside className="relative flex flex-col border-b bg-card lg:min-h-0 lg:border-b-0 lg:border-r">
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary to-primary-end"
              />
              <div className="flex items-center gap-3 px-5 py-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/fa-square-logo.png"
                  alt=""
                  className="h-9 w-9 rounded-lg"
                />
                <div className="leading-tight">
                  <div className="font-bold text-heading">FireAlert Admin</div>
                  <div className="text-xs text-muted-foreground">
                    by Plant-for-the-Planet
                  </div>
                </div>
              </div>
              <nav
                aria-label="Main"
                className="flex flex-col gap-3 px-3 pb-3 lg:min-h-0 lg:overflow-y-auto">
                {NAV.map(({title, items}) => (
                  <div key={title ?? 'top'}>
                    {title && (
                      <div className="px-3 pb-1 text-xs font-semibold text-muted-foreground">
                        {title}
                      </div>
                    )}
                    <ul className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
                      {items.map(({href, label, icon: Icon}) => (
                        <li key={href}>
                          <Link
                            href={href}
                            aria-current={current === href ? 'page' : undefined}
                            className={cn(
                              'flex items-center gap-3 rounded-md px-3 py-2 font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              current === href &&
                                'bg-accent text-primary-strong',
                            )}>
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
              <div className="mt-auto flex items-center justify-between gap-2 border-t px-5 py-3 text-xs">
                <span
                  className="truncate text-muted-foreground"
                  title={email ?? undefined}>
                  {email}
                </span>
                {/* Plain <a>: the logout route is handled by the proxy. */}
                <a
                  href={ADMIN_AUTH_ROUTES.logout}
                  className="flex shrink-0 items-center gap-1.5 font-semibold hover:text-primary-strong">
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Log out
                </a>
              </div>
            </aside>
            <div
              ref={content}
              className="relative lg:overflow-y-auto lg:overscroll-contain">
              <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
                {children}
              </main>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
