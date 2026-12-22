import type {InferGetServerSidePropsType} from 'next';
import {AdminPage} from '../../Components/admin/AdminPage';
import {
  formatAgo,
  formatCount,
  formatDateTime,
  formatMinutes,
} from '../../Components/admin/format';
import {
  EmptyRow,
  PageHeader,
  RefreshButton,
  Section,
  Stat,
  Stats,
} from '../../Components/admin/parts';
import {Badge} from '../../Components/admin/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../Components/admin/ui/table';
import {adminPage} from '../../server/admin/page';
import {prisma} from '../../server/db';
import {ProviderHealthRepository} from '../../Services/Admin/ProviderHealthRepository';
import {
  ProviderHealthService,
  type ProviderHealthReport,
  type ProviderStatus,
} from '../../Services/Admin/ProviderHealthService';

export const getServerSideProps = adminPage(() =>
  new ProviderHealthService(new ProviderHealthRepository(prisma)).getReport(),
);

export default function ProvidersPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Data providers" page={props}>
      {data => <View report={data} />}
    </AdminPage>
  );
}

const STATUS: Record<
  ProviderStatus,
  {label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary'}
> = {
  ok: {label: 'On time', variant: 'success'},
  late: {label: 'Late', variant: 'warning'},
  down: {label: 'Down', variant: 'destructive'},
  inactive: {label: 'Off', variant: 'secondary'},
};

function View({report}: {report: ProviderHealthReport}) {
  const {providers, generatedAt} = report;
  const active = providers.filter(p => p.isActive);
  const problems = active.filter(p => p.status !== 'ok');
  const events24h = providers.reduce((sum, p) => sum + p.events24h, 0);
  const backlog = providers.reduce((sum, p) => sum + p.unprocessed, 0);

  return (
    <>
      <PageHeader
        title="Data providers"
        description={`Where fire data comes from. Checked ${formatDateTime(
          generatedAt,
        )}`}>
        <RefreshButton />
      </PageHeader>

      <Stats>
        <Stat
          label="Switched on"
          value={`${active.length} of ${providers.length}`}
        />
        <Stat label="Late or down" value={String(problems.length)} />
        <Stat label="Detections, last 24 h" value={formatCount(events24h)} />
        <Stat label="Not yet processed" value={formatCount(backlog)} />
      </Stats>

      <Section
        title="Providers"
        description="Late: missed one fetch cycle. Down: missed two or more, or never ran.">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Provider</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Every</TableHead>
              <TableHead>Last run</TableHead>
              <TableHead>Last detection</TableHead>
              <TableHead className="text-right">24 h</TableHead>
              <TableHead className="text-right">7 days</TableHead>
              <TableHead className="text-right">Backlog</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {providers.length === 0 && (
              <EmptyRow columns={8}>No providers set up.</EmptyRow>
            )}
            {providers.map(p => (
              <TableRow
                key={p.id}
                className={p.isActive ? '' : 'text-muted-foreground'}>
                <TableCell>
                  <div className="font-semibold">{p.name ?? p.clientId}</div>
                  <code className="text-xs text-muted-foreground">
                    {p.clientId}
                  </code>
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS[p.status].variant}>
                    {STATUS[p.status].label}
                  </Badge>
                </TableCell>
                <TableCell>{formatMinutes(p.fetchFrequencyMin)}</TableCell>
                <TableCell title={formatDateTime(p.lastRun)}>
                  {formatAgo(p.lastRun, generatedAt)}
                </TableCell>
                <TableCell title={formatDateTime(p.lastEventDate)}>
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
            ))}
          </TableBody>
        </Table>
      </Section>
    </>
  );
}
