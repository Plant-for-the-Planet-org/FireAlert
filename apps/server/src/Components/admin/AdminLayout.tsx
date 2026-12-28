import {
  Activity,
  Bell,
  Flame,
  FlaskConical,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Satellite,
  Search,
  Siren,
  Users,
} from 'lucide-react';
import Head from 'next/head';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {ADMIN_AUTH_ROUTES} from '../../server/admin/routes';
import {sidebarCookie} from '../../server/admin/sidebar';
import {cn} from './lib/utils';
import {Button} from './ui/button';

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

// Only shown where fire tests are switched on.
const TESTING_NAV = {
  title: 'Testing',
  items: [{href: '/admin/tests', label: 'Fire tests', icon: FlaskConical}],
};

interface Props {
  title: string;
  /** Signed-in admin. Leave out on the login page to hide the navigation. */
  email?: string | null;
  fireTests?: boolean;
  /** First state of the sidebar, from the cookie. */
  sidebarHidden?: boolean;
  /** The children are a SplitView: no padding, and it scrolls by itself. */
  split?: boolean;
  children: ReactNode;
}

export function AdminLayout({
  title,
  email,
  fireTests,
  sidebarHidden = false,
  split,
  children,
}: Props) {
  const {pathname, asPath} = useRouter();
  // The content scrolls on its own on large screens, so Next.js cannot reset it.
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    content.current?.scrollTo(0, 0);
  }, [asPath]);

  const [hidden, setHidden] = useState(sidebarHidden);
  const toggle = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  const setSidebar = (next: boolean) => {
    document.cookie = sidebarCookie(next);
    toggled.current = true;
    setHidden(next);
  };
  // The pressed button is gone after a toggle, so focus the one replacing it.
  useEffect(() => {
    if (toggled.current) toggle.current?.focus();
  }, [hidden]);

  // Detail pages belong to the look up section.
  const current = /\/(users|sites)\//.test(pathname)
    ? '/admin/search'
    : pathname.startsWith('/admin/tests')
    ? '/admin/tests'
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
          <div
            className={cn(
              'lg:grid lg:h-screen lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden',
              hidden
                ? 'lg:grid-cols-[minmax(0,1fr)]'
                : 'lg:grid-cols-[15rem_minmax(0,1fr)]',
            )}>
            <aside
              id="admin-sidebar"
              className={cn(
                'relative flex-col border-b bg-card lg:min-h-0 lg:border-b-0 lg:border-r',
                hidden ? 'hidden' : 'flex',
              )}>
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
                {!hidden && (
                  <Button
                    ref={toggle}
                    variant="ghost"
                    size="sm"
                    className="-mr-2 ml-auto px-2"
                    title="Hide sidebar"
                    aria-label="Hide sidebar"
                    aria-expanded={true}
                    aria-controls="admin-sidebar"
                    onClick={() => setSidebar(true)}>
                    <PanelLeftClose aria-hidden="true" />
                  </Button>
                )}
              </div>
              <nav
                aria-label="Main"
                className="flex flex-col gap-3 px-3 pb-3 lg:min-h-0 lg:overflow-y-auto">
                {(fireTests ? [...NAV, TESTING_NAV] : NAV).map(
                  ({title, items}) => (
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
                              aria-current={
                                current === href ? 'page' : undefined
                              }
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
                  ),
                )}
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
            <div className="lg:flex lg:min-h-0 lg:flex-col">
              {hidden && (
                <div className="flex shrink-0 items-center border-b bg-card px-2 py-1">
                  <Button
                    ref={toggle}
                    variant="ghost"
                    size="sm"
                    className="px-2"
                    aria-expanded={false}
                    aria-controls="admin-sidebar"
                    onClick={() => setSidebar(false)}>
                    <PanelLeftOpen aria-hidden="true" />
                    Show sidebar
                  </Button>
                </div>
              )}
              <div
                ref={content}
                className={cn(
                  'relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain',
                  split && 'xl:overflow-hidden',
                )}>
                <main
                  className={
                    split
                      ? 'xl:h-full'
                      : 'mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8'
                  }>
                  {children}
                </main>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
