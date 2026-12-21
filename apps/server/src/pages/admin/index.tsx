import {RefreshCw} from 'lucide-react';
import type {GetServerSideProps, InferGetServerSidePropsType} from 'next';
import {useRouter} from 'next/router';
import {useState} from 'react';
import {AdminLayout} from '../../Components/admin/AdminLayout';
import {
  formatAgo,
  formatCount,
  formatMinutes,
} from '../../Components/admin/format';
import {Badge} from '../../Components/admin/ui/badge';
import {Button} from '../../Components/admin/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../Components/admin/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../Components/admin/ui/table';
import {ADMIN_AUTH_ROUTES} from '../../server/admin/routes';
import {requireAdmin} from '../../server/admin/requireAdmin';
import {prisma} from '../../server/db';
import {ProviderHealthRepository} from '../../Services/Admin/ProviderHealthRepository';
import {
  ProviderHealthService,
  type ProviderHealthReport,
  type ProviderStatus,
} from '../../Services/Admin/ProviderHealthService';

type Props =
  | {kind: 'ok'; email: string; report: ProviderHealthReport}
  | {kind: 'forbidden'; email: string | null};

export const getServerSideProps: GetServerSideProps<Props> = async ctx => {
  ctx.res.setHeader('Cache-Control', 'private, no-store');

  const auth = await requireAdmin(ctx);
  if (!auth.ok) {
    if ('redirect' in auth) return {redirect: auth.redirect};
    if ('notFound' in auth) return {notFound: true};
    ctx.res.statusCode = 403;
    return {props: {kind: 'forbidden', email: auth.forbidden.email}};
  }

  const report = await new ProviderHealthService(
    new ProviderHealthRepository(prisma),
  ).getReport();
  return {props: {kind: 'ok', email: auth.admin.email, report}};
};

const STATUS: Record<
  ProviderStatus,
  {label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary'}
> = {
  ok: {label: 'OK', variant: 'success'},
  late: {label: 'Late', variant: 'warning'},
  down: {label: 'Down', variant: 'destructive'},
  inactive: {label: 'Inactive', variant: 'secondary'},
};

export default function AdminHome(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  if (props.kind === 'forbidden') {
    return (
      <AdminLayout title="No access" email={props.email}>
        <Card className="mx-auto max-w-md">
          <CardHeader>
            <CardTitle>No admin access</CardTitle>
            <CardDescription>
              {props.email ? `${props.email} is` : 'This account is'} not a
              FireAlert admin. Ask a FireAlert admin to give your user the
              ROLE_ADMIN role, then sign in again.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <a href={ADMIN_AUTH_ROUTES.logout} className="text-sm underline">
              Sign in with another account
            </a>
          </CardContent>
        </Card>
      </AdminLayout>
    );
  }

  return <ProviderHealthView email={props.email} report={props.report} />;
}

function ProviderHealthView({
  email,
  report,
}: {
  email: string;
  report: ProviderHealthReport;
}) {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const {providers, generatedAt} = report;

  const active = providers.filter(p => p.isActive);
  const problems = active.filter(
    p => p.status === 'late' || p.status === 'down',
  );
  const events24h = providers.reduce((sum, p) => sum + p.events24h, 0);
  const backlog = providers.reduce((sum, p) => sum + p.unprocessed, 0);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await router.replace(router.asPath, undefined, {scroll: false});
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AdminLayout title="Provider health" email={email}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Provider health
          </h1>
          <p className="mt-1 text-muted-foreground">
            Fire data providers, how fresh their data is, and how fast it
            reaches FireAlert. Updated {new Date(generatedAt).toUTCString()}.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refresh()}
          disabled={refreshing}>
          <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
          Refresh
        </Button>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Active providers"
          value={`${active.length} / ${providers.length}`}
        />
        <Stat
          label="Late or down"
          value={String(problems.length)}
          tone={problems.length > 0 ? 'bad' : 'good'}
        />
        <Stat label="Detections, last 24 h" value={formatCount(events24h)} />
        <Stat label="Not yet processed" value={formatCount(backlog)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Providers</CardTitle>
          <CardDescription>
            Late = missed one fetch cycle. Down = missed three, or never ran.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Every</TableHead>
                <TableHead>Last run</TableHead>
                <TableHead>Last detection</TableHead>
                <TableHead className="text-right">24 h</TableHead>
                <TableHead className="text-right">7 d</TableHead>
                <TableHead className="text-right">Backlog</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-muted-foreground">
                    No providers found.
                  </TableCell>
                </TableRow>
              )}
              {providers.map(p => {
                const s = STATUS[p.status];
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="font-medium">{p.name ?? p.clientId}</div>
                      <code className="text-xs text-muted-foreground">
                        {p.clientId}
                      </code>
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.variant}>{s.label}</Badge>
                    </TableCell>
                    <TableCell>{formatMinutes(p.fetchFrequencyMin)}</TableCell>
                    <TableCell title={p.lastRun ?? undefined}>
                      {formatAgo(p.lastRun, generatedAt)}
                    </TableCell>
                    <TableCell title={p.lastEventDate ?? undefined}>
                      {formatAgo(p.lastEventDate, generatedAt)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCount(p.events24h)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCount(p.events7d)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCount(p.unprocessed)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'good' | 'bad';
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          className={
            'text-2xl font-semibold tabular-nums ' +
            (tone === 'bad'
              ? 'text-destructive'
              : tone === 'good'
              ? 'text-success'
              : '')
          }>
          {value}
        </div>
      </CardContent>
    </Card>
  );
}
