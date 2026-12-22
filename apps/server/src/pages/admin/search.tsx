import {Search} from 'lucide-react';
import type {InferGetServerSidePropsType} from 'next';
import {type IncomingMessage} from 'http';
import {AdminPage} from '../../Components/admin/AdminPage';
import {
  EmptyRow,
  PageHeader,
  Section,
  TextLink,
} from '../../Components/admin/parts';
import {Badge} from '../../Components/admin/ui/badge';
import {Button} from '../../Components/admin/ui/button';
import {Input} from '../../Components/admin/ui/input';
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
import {search} from '../../Services/Admin/LookupService';

// The form uses POST so that emails and phone numbers stay out of URLs and
// server logs.
async function readQuery(req: IncomingMessage): Promise<string> {
  if (req.method !== 'POST') return '';
  let body = '';
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > 2000) break;
  }
  return (new URLSearchParams(body).get('q') ?? '').trim().slice(0, 200);
}

export const getServerSideProps = adminPage(async ctx => {
  const query = await readQuery(ctx.req);
  return {
    query,
    result: query.length >= 3 ? await search(prisma, query) : null,
  };
});

export default function SearchPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Look up" page={props}>
      {({query, result}) => (
        <>
          <PageHeader
            title="Look up a user or site"
            description="Search by email, name, phone number, site name or ID. At least 3 characters."
          />
          <form
            method="post"
            action="/admin/search"
            role="search"
            className="mb-6 flex max-w-xl gap-2">
            <Input
              key={query}
              name="q"
              type="search"
              required
              minLength={3}
              defaultValue={query}
              aria-label="Search users and sites"
              placeholder="name@example.org or site name"
              className="flex-1"
            />
            <Button type="submit">
              <Search /> Search
            </Button>
          </form>

          {result && (
            <>
              <Section title="Users">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="text-right">Sites</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.users.length === 0 && (
                      <EmptyRow columns={3}>No user matches.</EmptyRow>
                    )}
                    {result.users.map(u => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <TextLink href={`/admin/users/${u.id}`}>
                            {u.email}
                          </TextLink>
                          {u.deleted && (
                            <Badge variant="secondary" className="ml-2">
                              Deleted
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{u.name ?? '-'}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {u.sites}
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
                      <TableHead>Owner</TableHead>
                      <TableHead>Monitoring</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.sites.length === 0 && (
                      <EmptyRow columns={3}>No site matches.</EmptyRow>
                    )}
                    {result.sites.map(s => (
                      <TableRow key={s.id}>
                        <TableCell>
                          <TextLink href={`/admin/sites/${s.id}`}>
                            {s.name ?? 'Unnamed site'}
                          </TextLink>
                          {s.deleted && (
                            <Badge variant="secondary" className="ml-2">
                              Deleted
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{s.owner ?? '-'}</TableCell>
                        <TableCell>{s.monitored ? 'On' : 'Off'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Section>
              <p className="text-xs text-muted-foreground">
                Shows up to 25 of each.
              </p>
            </>
          )}
        </>
      )}
    </AdminPage>
  );
}
