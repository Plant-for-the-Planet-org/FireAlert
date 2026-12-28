import {Flame, Search, X} from 'lucide-react';
import type {InferGetServerSidePropsType} from 'next';
import {useRouter} from 'next/router';
import {useState, type FormEvent} from 'react';
import {AdminPage} from '../../../Components/admin/AdminPage';
import {
  callFireTests,
  ErrorNote,
  errorText,
  FireFields,
  newFireForm,
  toFire,
} from '../../../Components/admin/fireTests';
import {channelName, formatDateTime} from '../../../Components/admin/format';
import {
  EmptyRow,
  EmptyState,
  PageHeader,
  Section,
  TextLink,
} from '../../../Components/admin/parts';
import {Badge} from '../../../Components/admin/ui/badge';
import {Button} from '../../../Components/admin/ui/button';
import {Input} from '../../../Components/admin/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../Components/admin/ui/table';
import {fireTestsEnabled} from '../../../server/admin/fireTests';
import {adminPage} from '../../../server/admin/page';
import {prisma} from '../../../server/db';
import {
  databaseHost,
  getRuns,
  getSources,
  type People,
} from '../../../Services/Admin/FireTestService';
import {type SearchResult} from '../../../Services/Admin/LookupService';

export const getServerSideProps = adminPage(async () => {
  if (!fireTestsEnabled()) return null;
  const [sources, runs] = await Promise.all([
    getSources(prisma),
    getRuns(prisma),
  ]);
  return {sources, runs, databaseHost: databaseHost()};
});

type FoundUser = SearchResult['users'][number];

const NOBODY: People = {users: [], sites: []};

function NewTest({sources}: {sources: string[]}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundUser[] | null>(null);
  const [people, setPeople] = useState(NOBODY);
  const [siteIds, setSiteIds] = useState<string[]>([]);
  const [siteFilter, setSiteFilter] = useState('');
  const [form, setForm] = useState(() => newFireForm(sources));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const findUsers = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const {users} = await callFireTests<{users: FoundUser[]}>({
        action: 'search',
        query,
      });
      setFound(users);
    });
  };

  const setUsers = (userIds: string[]) =>
    run(async () => {
      const next = userIds.length
        ? await callFireTests<People>({action: 'people', userIds})
        : NOBODY;
      setPeople(next);
      const known = new Set(next.sites.map(s => s.id));
      setSiteIds(ids => ids.filter(id => known.has(id)));
    });

  const userIds = people.users.map(u => u.id);
  const toggleSite = (id: string) =>
    setSiteIds(ids =>
      ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id],
    );

  const create = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const {runId} = await callFireTests<{runId: string}>({
        action: 'create',
        userIds,
        siteIds,
        fire: toFire(form),
      });
      await router.push(`/admin/tests/${runId}`);
    });
  };

  const shownSites = people.sites.filter(s =>
    (s.name ?? '').toLowerCase().includes(siteFilter.trim().toLowerCase()),
  );

  return (
    <>
      <Section
        title="1. Pick users"
        description="Only these people can get messages from the test.">
        <form
          onSubmit={findUsers}
          role="search"
          className="flex max-w-xl gap-2">
          <Input
            type="search"
            required
            minLength={3}
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Search users"
            placeholder="Email or name, at least 3 characters"
            className="flex-1"
          />
          <Button type="submit" variant="outline" disabled={busy}>
            <Search /> Search
          </Button>
        </form>

        {found && (
          <ul className="mt-3 max-w-xl divide-y rounded-md border">
            {found.length === 0 && (
              <li className="px-3 py-2 text-muted-foreground">
                No user matches.
              </li>
            )}
            {found.map(u => (
              <li
                key={u.id}
                className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate">
                  {u.email}{' '}
                  <span className="text-xs text-muted-foreground">
                    {u.sites} sites
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || userIds.includes(u.id)}
                  onClick={() => void setUsers([...userIds, u.id])}>
                  {userIds.includes(u.id) ? 'Added' : 'Add'}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {people.users.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {people.users.map(u => (
              <li
                key={u.id}
                className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2">
                <span className="font-semibold text-heading">{u.email}</span>
                {u.methods
                  .filter(m => m.usable)
                  .map(m => (
                    <Badge key={m.id} variant="success" title={m.destination}>
                      {channelName(m.method)}
                    </Badge>
                  ))}
                {u.problem && (
                  <Badge variant="warning">Gets no message: {u.problem}</Badge>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  aria-label={`Remove ${u.email}`}
                  disabled={busy}
                  onClick={() =>
                    void setUsers(userIds.filter(id => id !== u.id))
                  }>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <form onSubmit={create}>
        <Section
          title="2. Pick sites"
          description="Sites the picked users own or share. Up to 20.">
          {people.sites.length === 0 ? (
            <EmptyState>
              {people.users.length === 0
                ? 'Pick a user first.'
                : 'The picked users have no sites.'}
            </EmptyState>
          ) : (
            <>
              {people.sites.length > 8 && (
                <Input
                  type="search"
                  value={siteFilter}
                  onChange={e => setSiteFilter(e.target.value)}
                  aria-label="Filter sites"
                  placeholder="Filter by name"
                  className="mb-3 w-full max-w-xs"
                />
              )}
              <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
                {shownSites.map(s => (
                  <li key={s.id}>
                    <label className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 hover:bg-accent">
                      <input
                        type="checkbox"
                        checked={siteIds.includes(s.id)}
                        onChange={() => toggleSite(s.id)}
                      />
                      <span className="font-semibold text-heading">
                        {s.name ?? 'Unnamed site'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {s.type}, {s.owner ?? 'no owner'}
                      </span>
                      {!s.monitored && (
                        <Badge variant="warning">
                          Monitoring off: no alert
                        </Badge>
                      )}
                      {s.paused && (
                        <Badge variant="warning">Paused: no alert</Badge>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                {siteIds.length} picked
              </p>
            </>
          )}
        </Section>

        <Section
          title="3. Make fires"
          description="Saves the fires in the database. Nothing is sent.">
          <FireFields form={form} sources={sources} onChange={setForm} />
          <div className="mt-5 flex flex-col items-start gap-3">
            {error && <ErrorNote>{error}</ErrorNote>}
            <Button type="submit" disabled={busy || siteIds.length === 0}>
              <Flame /> Create test fires
            </Button>
          </div>
        </Section>
      </form>
    </>
  );
}

export default function FireTestsPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Fire tests" page={props}>
      {({sources, runs, databaseHost}) => (
        <>
          <PageHeader
            title="Fire tests"
            description="Make fires by hand, then run each cron step yourself and see what it does.">
            <Badge variant="outline">Database: {databaseHost}</Badge>
          </PageHeader>
          {sources.length === 0 ? (
            <EmptyState>
              There is no data provider in this database, so no fire can be
              made.
            </EmptyState>
          ) : (
            <NewTest sources={sources} />
          )}
          <Section title="Earlier tests" description="The last 20.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Created</TableHead>
                  <TableHead>Sites</TableHead>
                  <TableHead className="text-right">Fires</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.length === 0 && (
                  <EmptyRow columns={3}>No tests yet.</EmptyRow>
                )}
                {runs.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">
                      <TextLink href={`/admin/tests/${r.id}`}>
                        {formatDateTime(r.createdAt)}
                      </TextLink>
                    </TableCell>
                    <TableCell>{r.sites}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.fires}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </>
      )}
    </AdminPage>
  );
}
