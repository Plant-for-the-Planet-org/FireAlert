import {type DayPoint} from '../../Services/Admin/range';
import {formatCount, formatDay} from './format';
import {cn} from './lib/utils';
import {EmptyState} from './parts';

export interface Series {
  label: string;
  className: string;
}

/** Stacked daily bars in plain HTML, with a table for screen readers. */
export function BarChart({
  points,
  series,
}: {
  points: DayPoint[];
  series: Series[];
}) {
  const totals = points.map(p => p.values.reduce((a, b) => a + b, 0));
  const max = Math.max(...totals, 0);

  if (max === 0) {
    return <EmptyState>Nothing recorded in this time range.</EmptyState>;
  }

  return (
    <figure className="m-0">
      {series.length > 1 && (
        <ul className="mb-3 flex gap-4 text-xs text-muted-foreground">
          {series.map(s => (
            <li key={s.label} className="flex items-center gap-1.5">
              <span className={cn('h-2.5 w-2.5 rounded-sm', s.className)} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className="mb-1 text-xs text-muted-foreground">
        Peak {formatCount(max)} per day
      </div>
      <div className="flex h-40 items-end gap-px border-b" aria-hidden="true">
        {points.map((p, i) => (
          <div
            key={p.day}
            title={`${formatDay(p.day)}: ${series
              .map((s, j) => `${formatCount(p.values[j] ?? 0)} ${s.label}`)
              .join(', ')}`}
            className="flex h-full min-w-0 flex-1 flex-col-reverse hover:bg-muted">
            {(totals[i] ?? 0) > 0 &&
              series.map((s, j) => (
                <div
                  key={s.label}
                  className={s.className}
                  style={{height: `${((p.values[j] ?? 0) / max) * 100}%`}}
                />
              ))}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{formatDay(points[0]!.day)}</span>
        <span>{formatDay(points[points.length - 1]!.day)}</span>
      </div>
      {/* A table ignores the 1px size of sr-only, so a wrapper hides it. */}
      <div className="sr-only">
        <table>
          <thead>
            <tr>
              <th>Day</th>
              {series.map(s => (
                <th key={s.label}>{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map(p => (
              <tr key={p.day}>
                <td>{formatDay(p.day)}</td>
                {p.values.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
