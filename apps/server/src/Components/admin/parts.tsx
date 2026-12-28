import {RefreshCw} from 'lucide-react';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useState, type ReactNode} from 'react';
import {type Paging} from '../../Services/Admin/paging';
import {RANGES, type Range} from '../../Services/Admin/range';
import {formatCount} from './format';
import {cn} from './lib/utils';
import {Button, buttonVariants} from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import {TableCell, TableRow} from './ui/table';

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-heading">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-muted-foreground">{description}</p>
        )}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export function RefreshButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      await router.replace(router.asPath, undefined, {scroll: false});
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void refresh()}
      disabled={busy}>
      <RefreshCw className={busy ? 'animate-spin' : undefined} />
      Refresh
    </Button>
  );
}

export function RangeTabs({value}: {value: Range}) {
  const {pathname} = useRouter();
  return (
    <nav
      aria-label="Time range"
      className="flex rounded-md border bg-card p-0.5">
      {RANGES.map(days => (
        <Link
          key={days}
          href={{pathname, query: {days}}}
          scroll={false}
          aria-current={value === days ? 'true' : undefined}
          className={cn(
            'rounded px-3 py-1 text-xs font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === days && 'bg-accent text-primary-strong',
          )}>
          {days} days
        </Link>
      ))}
    </nav>
  );
}

export function Stats({
  compact,
  children,
}: {
  /** Always two columns, for the narrow half of a split page. */
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <dl
      className={cn(
        'mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border',
        !compact && 'lg:grid-cols-4',
      )}>
      {children}
    </dl>
  );
}

export function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="bg-card px-5 py-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-heading">
        {value}
      </dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

export function Section({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('mb-6', className)}>
      <CardHeader className="p-5 pb-4">
        <CardTitle>
          <h2 className="text-heading">{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="p-5 pt-0">{children}</CardContent>
    </Card>
  );
}

export function EmptyState({children}: {children: ReactNode}) {
  return (
    <p className="flex h-40 items-center justify-center rounded-md border border-dashed bg-muted/50 px-4 text-center text-muted-foreground">
      {children}
    </p>
  );
}

export function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <TableRow>
      <TableCell
        colSpan={columns}
        className="py-8 text-center text-muted-foreground">
        {children}
      </TableCell>
    </TableRow>
  );
}

export function TextLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="font-semibold text-primary-strong hover:underline">
      {children}
    </Link>
  );
}

/** Previous and next links. Keeps the other query values, such as the range. */
export function Pagination({
  paging: {page, pages, total, skip, take},
  param = 'page',
}: {
  paging: Paging;
  param?: string;
}) {
  const {pathname, query} = useRouter();
  if (pages === 1) return null;

  const link = (target: number, label: string) =>
    target < 1 || target > pages ? (
      <span
        aria-disabled="true"
        className={cn(
          buttonVariants({variant: 'outline', size: 'sm'}),
          'opacity-50',
        )}>
        {label}
      </span>
    ) : (
      <Link
        href={{pathname, query: {...query, [param]: target}}}
        scroll={false}
        className={buttonVariants({variant: 'outline', size: 'sm'})}>
        {label}
      </Link>
    );

  return (
    <nav
      aria-label="Pages"
      className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs tabular-nums text-muted-foreground">
        {formatCount(skip + 1)} to {formatCount(Math.min(skip + take, total))}{' '}
        of {formatCount(total)}
      </p>
      <div className="flex gap-2">
        {link(page - 1, 'Previous')}
        {link(page + 1, 'Next')}
      </div>
    </nav>
  );
}
