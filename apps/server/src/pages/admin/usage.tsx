import type {InferGetServerSidePropsType} from 'next';
import {AdminPage} from '../../Components/admin/AdminPage';
import {BarChart} from '../../Components/admin/BarChart';
import {channelName, formatCount} from '../../Components/admin/format';
import {
  EmptyRow,
  PageHeader,
  RangeTabs,
  Section,
  Stat,
  Stats,
} from '../../Components/admin/parts';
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
import {parseRange} from '../../Services/Admin/range';
import {getUsageStats} from '../../Services/Admin/UsageStatsService';

export const getServerSideProps = adminPage(async ctx => {
  const days = parseRange(ctx.query.days);
  return {days, ...(await getUsageStats(prisma, days))};
});

export default function UsagePage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Users and sites" page={props}>
      {data => (
        <>
          <PageHeader
            title="Users and sites"
            description="Who FireAlert protects.">
            <RangeTabs value={data.days} />
          </PageHeader>

          <Stats>
            <Stat
              label="Users"
              value={formatCount(data.users)}
              note={`${formatCount(data.newUsers)} new in ${data.days} days`}
            />
            <Stat label="Sites" value={formatCount(data.sites)} />
            <Stat
              label="Monitored sites"
              value={formatCount(data.monitored)}
              note={`${formatCount(data.paused)} paused right now`}
            />
            <Stat
              label="Monitored area, km²"
              value={formatCount(data.monitoredAreaKm2)}
              note="Approximate, includes radius"
            />
          </Stats>

          <Section title="New users per day">
            <BarChart
              points={data.signupsByDay}
              series={[{label: 'signups', className: 'bg-primary'}]}
            />
          </Section>

          <div className="grid gap-x-6 lg:grid-cols-2">
            <Section
              title="Users by alert channel"
              description="Active means verified and switched on.">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead className="text-right">Users</TableHead>
                    <TableHead className="text-right">Active</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.methods.length === 0 && (
                    <EmptyRow columns={3}>No alert methods yet.</EmptyRow>
                  )}
                  {data.methods.map(m => (
                    <TableRow key={m.method}>
                      <TableCell className="font-semibold">
                        {channelName(m.method)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(m.users)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(m.active)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>

            <Section
              title="Sites by source"
              description="Where the site was added.">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Sites</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.origins.length === 0 && (
                    <EmptyRow columns={2}>No sites yet.</EmptyRow>
                  )}
                  {data.origins.map(o => (
                    <TableRow key={o.origin}>
                      <TableCell className="font-semibold">
                        {o.origin}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(o.count)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          </div>
        </>
      )}
    </AdminPage>
  );
}
