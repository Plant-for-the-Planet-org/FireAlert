import type {InferGetServerSidePropsType} from 'next';
import {AffectedCells} from '../../Components/admin/affected';
import {AdminPage} from '../../Components/admin/AdminPage';
import {BarChart} from '../../Components/admin/BarChart';
import {
  formatCount,
  formatDateTime,
  formatMinutes,
} from '../../Components/admin/format';
import {
  EmptyRow,
  PageHeader,
  Pagination,
  RangeTabs,
  Section,
  Stat,
  Stats,
  TextLink,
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
import {getIncidentStats} from '../../Services/Admin/IncidentStatsService';
import {parsePage} from '../../Services/Admin/paging';
import {parseRange} from '../../Services/Admin/range';

export const getServerSideProps = adminPage(async ctx => {
  const days = parseRange(ctx.query.days);
  const page = parsePage(ctx.query.page);
  return {days, ...(await getIncidentStats(prisma, days, page))};
});

export default function IncidentsPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Fire incidents" page={props}>
      {data => (
        <>
          <PageHeader
            title="Fire incidents"
            description="Alerts on one site, close in time, form one incident.">
            <RangeTabs value={data.days} />
          </PageHeader>

          <Stats>
            <Stat label="Active now" value={formatCount(data.activeCount)} />
            <Stat
              label="Started"
              value={formatCount(data.started)}
              note={`Last ${data.days} days`}
            />
            <Stat
              label="Typical length"
              value={formatMinutes(
                data.medianHours === null ? null : data.medianHours * 60,
              )}
              note="Median of ended incidents"
            />
            <Stat
              label="Alerts stopped by user"
              value={formatCount(data.stopped)}
              note={`Last ${data.days} days`}
            />
          </Stats>

          <Section title="Incidents started per day">
            <BarChart
              points={data.byDay}
              series={[{label: 'incidents', className: 'bg-primary'}]}
            />
          </Section>

          <Section title="Active incidents" description="Newest first.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Site</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Latest alert</TableHead>
                  <TableHead className="text-right">Alerts</TableHead>
                  <TableHead>Review</TableHead>
                  <TableHead>Public page</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.active.length === 0 && (
                  <EmptyRow columns={7}>No active incidents.</EmptyRow>
                )}
                {data.active.map(i => (
                  <TableRow key={i.id}>
                    <AffectedCells site={i.site} />
                    <TableCell>{formatDateTime(i.startedAt)}</TableCell>
                    <TableCell>{formatDateTime(i.lastAlertAt)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCount(i.alerts)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          i.reviewStatus === 'STOP_ALERTS'
                            ? 'secondary'
                            : 'outline'
                        }>
                        {i.reviewStatus === 'STOP_ALERTS'
                          ? 'Alerts stopped'
                          : 'To review'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <TextLink href={`/incident/${i.id}`}>Open</TextLink>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination paging={data.paging} />
          </Section>
        </>
      )}
    </AdminPage>
  );
}
