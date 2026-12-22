import type {InferGetServerSidePropsType} from 'next';
import {Fragment} from 'react';
import {AffectedCells} from '../../Components/admin/affected';
import {AdminPage} from '../../Components/admin/AdminPage';
import {formatCount, formatDay} from '../../Components/admin/format';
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
import {getAlertStats} from '../../Services/Admin/AlertStatsService';
import {parsePage} from '../../Services/Admin/paging';
import {parseRange} from '../../Services/Admin/range';

export const getServerSideProps = adminPage(async ctx => {
  const days = parseRange(ctx.query.days);
  const page = parsePage(ctx.query.page);
  return {days, ...(await getAlertStats(prisma, days, page))};
});

export default function AlertsPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Fire alerts" page={props}>
      {data => (
        <>
          <PageHeader
            title="Fire alerts"
            description="One fire detection near one monitored site.">
            <RangeTabs value={data.days} />
          </PageHeader>

          <Stats>
            <Stat
              label="Alerts"
              value={formatCount(data.total)}
              note={`Last ${data.days} days`}
            />
            <Stat label="High confidence" value={formatCount(data.high)} />
            <Stat label="In an incident" value={formatCount(data.inIncident)} />
            <Stat
              label="Waiting to process"
              value={formatCount(data.waiting)}
            />
          </Stats>

          <Section title="Alerts by day" description="Newest first.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time (UTC)</TableHead>
                  <TableHead>Site</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Page</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.alerts.length === 0 && (
                  <EmptyRow columns={7}>No alerts in this range.</EmptyRow>
                )}
                {data.alerts.map((a, i) => {
                  const day = a.eventDate.slice(0, 10);
                  const newDay =
                    day !== data.alerts[i - 1]?.eventDate.slice(0, 10);
                  return (
                    <Fragment key={a.id}>
                      {newDay && (
                        <TableRow>
                          <TableHead
                            colSpan={7}
                            scope="colgroup"
                            className="bg-accent font-bold text-heading">
                            {formatDay(day)}
                          </TableHead>
                        </TableRow>
                      )}
                      <TableRow>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {a.eventDate.slice(11, 16)}
                        </TableCell>
                        <AffectedCells site={a.site} />
                        <TableCell className="text-xs">
                          {a.detectedBy}
                        </TableCell>
                        <TableCell className="capitalize">
                          {a.confidence}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={a.isProcessed ? 'secondary' : 'outline'}>
                            {a.isProcessed ? 'Processed' : 'Waiting'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <TextLink href={`/alert/${a.id}`}>Open</TextLink>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination paging={data.paging} />
          </Section>
        </>
      )}
    </AdminPage>
  );
}
