import {type ReactNode} from 'react';
import {type AdminPageProps} from '../../server/admin/page';
import {ADMIN_AUTH_ROUTES} from '../../server/admin/routes';
import {AdminLayout} from './AdminLayout';
import {Card, CardContent, CardHeader, CardTitle} from './ui/card';

/** Layout for an admin page, including the "not an admin" state. */
export function AdminPage<T>({
  title,
  page,
  split,
  children,
}: {
  title: string;
  page: AdminPageProps<T>;
  /** The page renders a SplitView, which fills the whole content area. */
  split?: boolean;
  children: (data: T) => ReactNode;
}) {
  if (page.kind === 'ok') {
    return (
      <AdminLayout
        title={title}
        email={page.email}
        fireTests={page.fireTests}
        sidebarHidden={page.sidebarHidden}
        split={split}>
        {children(page.data)}
      </AdminLayout>
    );
  }
  return (
    <AdminLayout title="No access">
      <Card className="mx-auto mt-16 max-w-md overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-primary to-primary-end" />
        <CardHeader>
          <CardTitle>No admin access</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p>
            {page.email ?? 'This account'} is not a FireAlert admin. Ask an
            admin to give your user the ROLE_ADMIN role, then sign in again.
          </p>
          <a
            href={ADMIN_AUTH_ROUTES.logout}
            className="font-semibold text-primary-strong underline">
            Sign in with another account
          </a>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
