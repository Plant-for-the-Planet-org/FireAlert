import type {InferGetServerSidePropsType} from 'next';
import {AdminPage} from '../../../Components/admin/AdminPage';
import {channelName, formatDateTime} from '../../../Components/admin/format';
import {
  EmptyRow,
  PageHeader,
  Pagination,
  Section,
  TextLink,
} from '../../../Components/admin/parts';
import {AlertCheck, Messages} from '../../../Components/admin/support';
import {Badge} from '../../../Components/admin/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../Components/admin/ui/table';
import {adminPage} from '../../../server/admin/page';
import {prisma} from '../../../server/db';
import {getUserDetail} from '../../../Services/Admin/LookupService';
import {parsePage} from '../../../Services/Admin/paging';

export const getServerSideProps = adminPage(ctx =>
  getUserDetail(prisma, String(ctx.params?.id), parsePage(ctx.query.sitesPage)),
);

export default function UserPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="User" page={props}>
      {user => (
        <>
          <PageHeader
            title={user.email}
            description={`${user.name ?? 'No name'} · ${
              user.plan
            } plan · joined ${formatDateTime(
              user.signupDate,
            )} · last login ${formatDateTime(user.lastLogin)}`}
          />
          <AlertCheck reasons={user.reasons} />

          <Section title="Alert methods">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Channel</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>Verified</TableHead>
                  <TableHead>Switched</TableHead>
                  <TableHead className="text-right">Failed sends</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {user.methods.length === 0 && (
                  <EmptyRow columns={5}>No alert methods.</EmptyRow>
                )}
                {user.methods.map(m => (
                  <TableRow key={m.id}>
                    <TableCell className="font-semibold">
                      {channelName(m.method)}
                    </TableCell>
                    <TableCell className="break-all">
                      {m.destination}
                      {m.deviceName && (
                        <span className="text-muted-foreground">
                          {' '}
                          ({m.deviceName})
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{m.isVerified ? 'Yes' : 'No'}</TableCell>
                    <TableCell>
                      <Badge variant={m.isEnabled ? 'success' : 'secondary'}>
                        {m.isEnabled ? 'On' : 'Off'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {m.failCount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>

          <Section title="Sites">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Site</TableHead>
                  <TableHead>Monitoring</TableHead>
                  <TableHead>Paused until</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {user.sites.length === 0 && (
                  <EmptyRow columns={3}>No sites of their own.</EmptyRow>
                )}
                {user.sites.map(s => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <TextLink href={`/admin/sites/${s.id}`}>
                        {s.name ?? 'Unnamed site'}
                      </TextLink>
                    </TableCell>
                    <TableCell>{s.isMonitored ? 'On' : 'Off'}</TableCell>
                    <TableCell>
                      {s.stopAlertUntil
                        ? formatDateTime(s.stopAlertUntil)
                        : '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination paging={user.sitesPaging} param="sitesPage" />
          </Section>

          <Messages messages={user.messages} />
        </>
      )}
    </AdminPage>
  );
}
