import type {InferGetServerSidePropsType} from 'next';
import {Fragment, useMemo} from 'react';
import {AffectedCells} from '../../Components/admin/affected';
import {AdminPage} from '../../Components/admin/AdminPage';
import {
  formatCount,
  formatDateTime,
  formatDay,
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
import {
  MapCell,
  MapHead,
  SplitView,
  toMapSites,
  useMapSelection,
} from '../../Components/admin/split';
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
import {
  getAlertStats,
  type AlertStats,
} from '../../Services/Admin/AlertStatsService';
import {parsePage} from '../../Services/Admin/paging';
import {parseRange, type Range} from '../../Services/Admin/range';

export const getServerSideProps = adminPage(async ctx => {
  const days = parseRange(ctx.query.days);
  const page = parsePage(ctx.query.page);
  return {days, ...(await getAlertStats(prisma, days, page))};
});

export default function AlertsPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Fire alerts" page={props} split>
      {data => <Alerts data={data} />}
    </AdminPage>
  );
}

function Alerts({data}: {data: AlertStats & {days: Range}}) {
  const {selectedId, onSelect, rowProps, cellProps} = useMapSelection(data);
  const map = useMemo(
    () => ({
      sites: toMapSites(
        data.alerts.map(a => a.site),
        data.shapes,
      ),
      items: data.alerts.map(a => ({
        id: a.id,
        siteId: a.site.id,
        label: a.site.name ?? 'Unnamed site',
        note: `${formatDateTime(a.eventDate)} · ${a.detectedBy}`,
        href: `/alert/${a.id}`,
        fires: [a],
      })),
    }),
    [data],
  );

  return (
    <SplitView map={{...map, selectedId, onSelect}}>
      <PageHeader
        title="Fire alerts"
        description="One fire detection near one monitored site.">
        <RangeTabs value={data.days} />
      </PageHeader>

      <Stats compact>
        <Stat
          label="Alerts"
          value={formatCount(data.total)}
          note={`Last ${data.days} days`}
        />
        <Stat label="High confidence" value={formatCount(data.high)} />
        <Stat label="In an incident" value={formatCount(data.inIncident)} />
        <Stat label="Waiting to process" value={formatCount(data.waiting)} />
      </Stats>

      <Section title="Alerts by day" description="Newest first.">
        <Table>
          <TableHeader>
            <TableRow>
              <MapHead />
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
              <EmptyRow columns={8}>No alerts in this range.</EmptyRow>
            )}
            {data.alerts.map((a, i) => {
              const day = a.eventDate.slice(0, 10);
              const newDay = day !== data.alerts[i - 1]?.eventDate.slice(0, 10);
              return (
                <Fragment key={a.id}>
                  {newDay && (
                    <TableRow>
                      <TableHead
                        colSpan={8}
                        scope="colgroup"
                        className="bg-accent font-bold text-heading">
                        {formatDay(day)}
                      </TableHead>
                    </TableRow>
                  )}
                  <TableRow {...rowProps(a.id)}>
                    <MapCell
                      {...cellProps(a.id)}
                      label={`alert at ${a.eventDate.slice(11, 16)}`}
                    />
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {a.eventDate.slice(11, 16)}
                    </TableCell>
                    <AffectedCells site={a.site} />
                    <TableCell className="text-xs">{a.detectedBy}</TableCell>
                    <TableCell className="capitalize">{a.confidence}</TableCell>
                    <TableCell>
                      <Badge variant={a.isProcessed ? 'secondary' : 'outline'}>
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
    </SplitView>
  );
}
