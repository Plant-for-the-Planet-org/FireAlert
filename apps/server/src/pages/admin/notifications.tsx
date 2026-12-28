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
import {getNotificationStats} from '../../Services/Admin/NotificationStatsService';
import {parseRange} from '../../Services/Admin/range';

export const getServerSideProps = adminPage(async ctx => {
  const days = parseRange(ctx.query.days);
  return {days, ...(await getNotificationStats(prisma, days))};
});

const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : '-';

export default function NotificationsPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Notifications" page={props}>
      {({days, channels, byDay, methods}) => {
        const total = (key: 'delivered' | 'notSent' | 'waiting') =>
          channels.reduce((sum, c) => sum + c[key], 0);
        const delivered = total('delivered');
        const notSent = total('notSent');
        const waiting = total('waiting');
        return (
          <>
            <PageHeader
              title="Notifications"
              description="Did messages reach people?">
              <RangeTabs value={days} />
            </PageHeader>

            <Stats>
              <Stat label="Delivered" value={formatCount(delivered)} />
              <Stat label="Not sent" value={formatCount(notSent)} />
              <Stat label="Waiting" value={formatCount(waiting)} />
              <Stat
                label="Delivery rate"
                value={percent(delivered, delivered + notSent)}
                note="Waiting messages not counted"
              />
            </Stats>

            <Section title="Messages per day">
              <BarChart
                points={byDay}
                series={[
                  {label: 'delivered', className: 'bg-success'},
                  {label: 'not sent', className: 'bg-destructive'},
                  {label: 'waiting', className: 'bg-warning'},
                ]}
              />
            </Section>

            <Section
              title="By channel"
              description="Not sent covers both failed sends and switched-off alert methods.">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead className="text-right">Delivered</TableHead>
                    <TableHead className="text-right">Not sent</TableHead>
                    <TableHead className="text-right">Waiting</TableHead>
                    <TableHead className="text-right">Delivery rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {channels.length === 0 && (
                    <EmptyRow columns={5}>
                      No messages in this time range.
                    </EmptyRow>
                  )}
                  {channels.map(c => (
                    <TableRow key={c.channel}>
                      <TableCell className="font-semibold">
                        {channelName(c.channel)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(c.delivered)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(c.notSent)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(c.waiting)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {percent(c.delivered, c.delivered + c.notSent)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>

            <Section
              title="Alert method health"
              description="How things stand now, not tied to the time range.">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Channel</TableHead>
                    <TableHead className="text-right">Set up</TableHead>
                    <TableHead className="text-right">
                      With failed sends
                    </TableHead>
                    <TableHead className="text-right">Switched off</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {methods.length === 0 && (
                    <EmptyRow columns={4}>No alert methods yet.</EmptyRow>
                  )}
                  {methods.map(m => (
                    <TableRow key={m.method}>
                      <TableCell className="font-semibold">
                        {channelName(m.method)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(m.total)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(m.failing)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(m.off)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          </>
        );
      }}
    </AdminPage>
  );
}
