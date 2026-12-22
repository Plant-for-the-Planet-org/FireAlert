import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  TriangleAlert,
} from 'lucide-react';
import type {InferGetServerSidePropsType} from 'next';
import Link from 'next/link';
import {AdminPage} from '../../Components/admin/AdminPage';
import {BarChart} from '../../Components/admin/BarChart';
import {formatCount, formatDateTime} from '../../Components/admin/format';
import {cn} from '../../Components/admin/lib/utils';
import {PageHeader, RefreshButton, Section} from '../../Components/admin/parts';
import {adminPage} from '../../server/admin/page';
import {prisma} from '../../server/db';
import {
  getOverview,
  type Overview,
  type StageState,
} from '../../Services/Admin/OverviewService';

export const getServerSideProps = adminPage(() => getOverview(prisma));

export default function OverviewPage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Overview" page={props}>
      {data => <View data={data} />}
    </AdminPage>
  );
}

const STATE: Record<
  StageState,
  {label: string; icon: typeof CircleCheck; text: string; bar: string}
> = {
  ok: {
    label: 'Working',
    icon: CircleCheck,
    text: 'text-success',
    bar: 'bg-success',
  },
  warn: {
    label: 'Check',
    icon: TriangleAlert,
    text: 'text-foreground',
    bar: 'bg-warning',
  },
  bad: {
    label: 'Problem',
    icon: CircleAlert,
    text: 'text-destructive',
    bar: 'bg-destructive',
  },
};

function View({data}: {data: Overview}) {
  const {stages, issues, alertsByDay, generatedAt} = data;
  return (
    <>
      <PageHeader
        title={
          issues.length === 0
            ? 'FireAlert is working'
            : 'FireAlert needs a look'
        }
        description={`Checked ${formatDateTime(generatedAt)}`}>
        <RefreshButton />
      </PageHeader>

      <ol className="m-0 mb-6 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map(stage => {
          const s = STATE[stage.state];
          return (
            <li key={stage.key}>
              <Link
                href={stage.href}
                className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-colors hover:border-primary">
                <span className={cn('h-1', s.bar)} />
                <span className="flex flex-1 flex-col gap-1 p-4">
                  <span className="flex items-center justify-between font-semibold text-heading">
                    {stage.label}
                    <ArrowRight
                      className="h-4 w-4 text-muted-foreground group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-3xl font-bold tabular-nums text-heading">
                    {formatCount(stage.value)}
                  </span>
                  <span>{stage.unit}</span>
                  <span className="text-xs text-muted-foreground">
                    {stage.note}
                  </span>
                  <span
                    className={cn(
                      'mt-2 flex items-center gap-1.5 text-xs font-semibold',
                      s.text,
                    )}>
                    <s.icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {s.label}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      <Section title="Needs attention">
        {issues.length === 0 ? (
          <p className="text-muted-foreground">Nothing right now.</p>
        ) : (
          <ul className="divide-y">
            {issues.map(issue => {
              const s = STATE[issue.state];
              return (
                <li key={issue.text}>
                  <Link
                    href={issue.href}
                    className="flex items-center gap-3 py-2.5 hover:text-primary-strong">
                    <s.icon
                      className={cn('h-4 w-4 shrink-0', s.text)}
                      aria-label={s.label}
                    />
                    {issue.text}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Site alerts per day" description="Last 14 days.">
        <BarChart
          points={alertsByDay}
          series={[{label: 'alerts', className: 'bg-primary'}]}
        />
      </Section>
    </>
  );
}
