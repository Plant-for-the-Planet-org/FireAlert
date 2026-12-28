import {Check, Play, Plus, Send} from 'lucide-react';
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
  WarningNote,
} from '../../../Components/admin/fireTests';
import {channelName, formatDateTime} from '../../../Components/admin/format';
import {
  EmptyRow,
  PageHeader,
  Section,
  Stat,
  Stats,
  TextLink,
} from '../../../Components/admin/parts';
import {Badge} from '../../../Components/admin/ui/badge';
import {Button} from '../../../Components/admin/ui/button';
import {Select} from '../../../Components/admin/ui/select';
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
  getRun,
  type Run,
  type StepId,
} from '../../../Services/Admin/FireTestService';

export const getServerSideProps = adminPage(async ctx =>
  fireTestsEnabled() ? getRun(prisma, String(ctx.params?.runId)) : null,
);

// The order of the n8n workflow.
const STEPS: Array<{id: StepId; text: string; unit: string}> = [
  {
    id: 'geo-event-fetcher',
    text: 'Matches the fires with their site and creates alerts. Your fires take the place of the satellite data.',
    unit: 'fires to check',
  },
  {
    id: 'site-incident-manager',
    text: 'Groups the alerts into incidents.',
    unit: 'alerts to group',
  },
  {
    id: 'notification-creator',
    text: 'Writes the messages for the picked users. Sends nothing.',
    unit: 'alerts and incidents to handle',
  },
  {
    id: 'notification-sender',
    text: 'Sends the messages for real. You see and confirm them first.',
    unit: 'messages to send',
  },
];

const STATUS = {
  delivered: {label: 'Sent', variant: 'success'},
  notSent: {label: 'Not sent', variant: 'destructive'},
  waiting: {label: 'Waiting', variant: 'warning'},
} as const;

type Message = Run['messages'][number];

function ConfirmSend({
  messages,
  busy,
  onSend,
  onCancel,
}: {
  messages: Message[];
  busy: boolean;
  onSend: () => void;
  onCancel: () => void;
}) {
  const [sure, setSure] = useState(false);
  const counts = new Map<string, number>();
  for (const m of messages) {
    const to = `${channelName(m.method)}: ${m.destination}`;
    counts.set(to, (counts.get(to) ?? 0) + 1);
  }
  return (
    <div className="mt-3 rounded-md border border-warning bg-warning-soft p-4">
      <p className="font-semibold text-warning-foreground">
        This sends {messages.length} real messages to:
      </p>
      <ul className="my-2 list-disc break-all pl-5">
        {Array.from(counts).map(([to, count]) => (
          <li key={to}>
            {to} ({count})
          </li>
        ))}
      </ul>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={sure}
          onChange={e => setSure(e.target.checked)}
        />
        These people know a test is coming.
      </label>
      <div className="mt-3 flex gap-2">
        <Button disabled={!sure || busy} onClick={onSend}>
          <Send /> Send {messages.length} messages
        </Button>
        <Button variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function Steps({run}: {run: Run}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(() => newFireForm(run.sources));
  const [siteId, setSiteId] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nextIndex = STEPS.findIndex(s => run.pending[s.id] > 0);
  const next = STEPS[nextIndex]?.id;
  const sendable = run.messages.filter(m => m.sendable);
  const canEnd =
    run.activeIncidents > 0 && (!next || next === 'notification-sender');

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const {message} = await callFireTests<{message: string}>({
        ...body,
        runId: run.id,
      });
      setResult(message);
      setConfirming(false);
      setAdding(false);
    } catch (e) {
      setError(errorText(e));
    }
    // Also after an error: part of the work may be done.
    await router.replace(router.asPath, undefined, {scroll: false});
    setBusy(false);
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    void act({
      action: 'add',
      siteIds: siteId ? [siteId] : run.sites.map(s => s.id),
      fire: toFire(form),
    });
  };

  return (
    <Section
      title="Steps"
      description="Same order and same code as the live crons, but only for this test. The cron schedule is not used.">
      <ol className="flex flex-col divide-y rounded-md border">
        {STEPS.map((step, i) => {
          const count = run.pending[step.id];
          const isSend = step.id === 'notification-sender';
          return (
            <li key={step.id} className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-heading">
                  {nextIndex === -1 || i < nextIndex ? (
                    <Check className="h-4 w-4" aria-label="Done" />
                  ) : (
                    i + 1
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-heading">{step.id}</div>
                  <p className="text-muted-foreground">{step.text}</p>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {count} {step.unit}
                </span>
                <Button
                  variant={next === step.id ? 'default' : 'outline'}
                  disabled={busy || next !== step.id || (isSend && confirming)}
                  onClick={() =>
                    isSend
                      ? setConfirming(true)
                      : void act({action: 'step', step: step.id})
                  }>
                  {isSend ? <Send /> : <Play />}
                  {isSend ? 'Review and send' : 'Run'}
                </Button>
              </div>
              {isSend && confirming && sendable.length > 0 && (
                <ConfirmSend
                  messages={sendable}
                  busy={busy}
                  onCancel={() => setConfirming(false)}
                  onSend={() =>
                    void act({
                      action: 'send',
                      confirmed: true,
                      messageIds: sendable.map(m => m.id),
                    })
                  }
                />
              )}
            </li>
          );
        })}
      </ol>

      <div aria-live="polite" className="mt-4 flex flex-col gap-3">
        {result && (
          <p className="flex items-center gap-2 rounded-md bg-success-soft px-3 py-2 text-success">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            {result}
          </p>
        )}
        {run.noMessageReasons.length > 0 && (
          <WarningNote
            title="Who gets no message, and why"
            items={run.noMessageReasons}
          />
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={busy}
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}>
          <Plus /> Add more fires
        </Button>
        <Button
          variant="outline"
          disabled={busy || !canEnd}
          onClick={() => void act({action: 'end'})}>
          End the fire now
        </Button>
        <span className="text-xs text-muted-foreground">
          Ending skips the quiet hours, so you can test the end message.
        </span>
      </div>

      {adding && (
        <form onSubmit={add} className="mt-4 rounded-md border p-4">
          <label className="mb-4 flex flex-col gap-1 sm:max-w-xs">
            <span className="text-xs font-semibold text-heading">Site</span>
            <Select value={siteId} onChange={e => setSiteId(e.target.value)}>
              <option value="">All sites of this test</option>
              {run.sites.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name ?? 'Unnamed site'}
                </option>
              ))}
            </Select>
          </label>
          <FireFields form={form} sources={run.sources} onChange={setForm} />
          <Button type="submit" className="mt-4" disabled={busy}>
            Add fires
          </Button>
        </form>
      )}
    </Section>
  );
}

export default function FireTestPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Fire test" page={props}>
      {run => (
        <>
          <PageHeader
            title="Fire test"
            description={
              <>
                {run.sites.map(s => s.name ?? 'Unnamed site').join(', ')}.
                Messages can go to{' '}
                {run.users.map(u => u.email).join(', ') || 'nobody'}.
              </>
            }>
            <Badge variant="outline">Database: {run.databaseHost}</Badge>
          </PageHeader>
          <Stats>
            <Stat label="Fires" value={String(run.fires.length)} />
            <Stat
              label="Alerts"
              value={String(run.fires.filter(f => f.alertId).length)}
            />
            <Stat
              label="Incidents started"
              value={String(run.incidents.length)}
              note={`${run.activeIncidents} open`}
            />
            <Stat
              label="Messages"
              value={String(run.messages.length)}
              note={`${
                run.messages.filter(m => m.status === 'delivered').length
              } sent`}
            />
          </Stats>

          <Steps key={run.id} run={run} />

          <Section
            title="Messages"
            description="The exact text each person gets.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>To</TableHead>
                  <TableHead>About</TableHead>
                  <TableHead>Text</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.messages.length === 0 && (
                  <EmptyRow columns={4}>
                    {run.noMessageReasons[0] ??
                      'No messages. They appear after notification-creator.'}
                  </EmptyRow>
                )}
                {run.messages.map(m => (
                  <TableRow key={m.id}>
                    <TableCell className="break-all align-top">
                      <div className="font-semibold text-heading">
                        {channelName(m.method)}
                      </div>
                      {m.destination}
                    </TableCell>
                    <TableCell className="whitespace-nowrap align-top">
                      {m.kind}
                    </TableCell>
                    <TableCell className="align-top">
                      {m.subject && (
                        <div className="font-semibold text-heading">
                          {m.subject}
                        </div>
                      )}
                      <div className="whitespace-pre-line">{m.message}</div>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={STATUS[m.status].variant}>
                        {STATUS[m.status].label}
                      </Badge>
                      {m.problem && (
                        <div className="mt-1 text-xs text-muted-foreground">
                          {m.problem}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>

          <Section title="Incidents" description="Started by this test.">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Site</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead className="text-right">Alerts</TableHead>
                  <TableHead>Public page</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.incidents.length === 0 && (
                  <EmptyRow columns={4}>
                    No incidents. They appear after site-incident-manager.
                  </EmptyRow>
                )}
                {run.incidents.map(i => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <TextLink href={`/admin/sites/${i.siteId}`}>
                        {i.siteName ?? 'Unnamed site'}
                      </TextLink>
                    </TableCell>
                    <TableCell>
                      <Badge variant={i.active ? 'warning' : 'secondary'}>
                        {i.active ? 'Open' : 'Ended'}
                      </Badge>{' '}
                      {i.merged && <Badge>Merged</Badge>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {i.alerts}
                    </TableCell>
                    <TableCell>
                      <TextLink href={`/incident/${i.id}`}>Open</TextLink>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>

          <Section title="Fires">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Seen</TableHead>
                  <TableHead>Site</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Alert</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.fires.map(f => (
                  <TableRow key={f.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(f.eventDate)}
                    </TableCell>
                    <TableCell>{f.siteName ?? 'Unnamed site'}</TableCell>
                    <TableCell>{f.source}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {f.latitude.toFixed(5)}, {f.longitude.toFixed(5)}
                    </TableCell>
                    <TableCell>
                      {f.alertId ? (
                        <TextLink href={`/alert/${f.alertId}`}>Open</TextLink>
                      ) : f.checked ? (
                        'None: outside the site, or alerts are off'
                      ) : (
                        'Not checked yet'
                      )}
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
