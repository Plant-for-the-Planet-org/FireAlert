// Parts shared by the fire test pages (/admin/tests).
import {CircleAlert} from 'lucide-react';
import {type ReactNode} from 'react';
import {type FireInput} from '../../Services/Admin/FireTestService';
import {Input} from './ui/input';
import {Select} from './ui/select';

/** Calls the fire test API. Throws an Error with a message to show. */
export async function callFireTests<T>(
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch('/api/admin/fire-tests', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as
    | (T & {error?: string})
    | null;
  if (!res.ok || !json) {
    throw new Error(json?.error ?? 'The server did not answer. Try again.');
  }
  return json;
}

export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : String(e);

export function ErrorNote({children}: {children: ReactNode}) {
  return (
    <p
      role="alert"
      className="flex items-center gap-2 rounded-md bg-destructive-soft px-3 py-2 text-destructive">
      <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

export function WarningNote({title, items}: {title: string; items: string[]}) {
  return (
    <div className="rounded-md border border-warning bg-warning-soft px-3 py-2 text-warning-foreground">
      <p className="font-semibold">{title}</p>
      <ul className="list-disc pl-5">
        {items.map(item => (
          <li key={item} className="break-words">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-heading">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Form values. Numbers stay text while the admin types. */
export interface FireForm {
  source: string;
  confidence: FireInput['confidence'];
  count: string;
  minutesAgo: string;
  place: FireInput['place'];
  close: boolean;
  latitude: string;
  longitude: string;
}

export const newFireForm = (sources: string[]): FireForm => ({
  source: sources[0] ?? '',
  confidence: 'high',
  count: '2',
  minutesAgo: '0',
  place: 'inside',
  close: true,
  latitude: '',
  longitude: '',
});

export const toFire = (form: FireForm): FireInput => {
  const point = form.place === 'point';
  return {
    source: form.source,
    confidence: form.confidence,
    count: point ? 1 : Number(form.count),
    minutesAgo: Number(form.minutesAgo),
    place: form.place,
    close: form.close,
    ...(point && {
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
    }),
  };
};

export function FireFields({
  form,
  sources,
  onChange,
}: {
  form: FireForm;
  sources: string[];
  onChange: (form: FireForm) => void;
}) {
  const set = (change: Partial<FireForm>) => onChange({...form, ...change});
  const point = form.place === 'point';
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Where">
        <Select
          value={form.place}
          onChange={e => set({place: e.target.value as FireForm['place']})}>
          <option value="inside">Inside the site</option>
          <option value="near">Outside, in the alert radius</option>
          <option value="point">At a location I enter</option>
        </Select>
      </Field>
      {point ? (
        <>
          <Field label="Latitude">
            <Input
              type="number"
              step="any"
              min={-90}
              max={90}
              required
              value={form.latitude}
              onChange={e => set({latitude: e.target.value})}
            />
          </Field>
          <Field label="Longitude">
            <Input
              type="number"
              step="any"
              min={-180}
              max={180}
              required
              value={form.longitude}
              onChange={e => set({longitude: e.target.value})}
            />
          </Field>
        </>
      ) : (
        <>
          <Field
            label="Fires per site"
            hint="Two or more are needed for an end message.">
            <Input
              type="number"
              min={1}
              max={25}
              required
              value={form.count}
              onChange={e => set({count: e.target.value})}
            />
          </Field>
          <Field label="Spread">
            <Select
              value={form.close ? 'close' : 'spread'}
              onChange={e => set({close: e.target.value === 'close'})}>
              <option value="close">Close together (one incident)</option>
              <option value="spread">Anywhere in the area</option>
            </Select>
          </Field>
        </>
      )}
      <Field label="Source">
        <Select
          value={form.source}
          onChange={e => set({source: e.target.value})}>
          {sources.map(s => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </Field>
      <Field label="Confidence">
        <Select
          value={form.confidence}
          onChange={e =>
            set({confidence: e.target.value as FireForm['confidence']})
          }>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </Select>
      </Field>
      <Field
        label="Seen how many minutes ago"
        hint="Over 180, the fire gets no incident. This is how the cron works.">
        <Input
          type="number"
          min={0}
          max={1440}
          required
          value={form.minutesAgo}
          onChange={e => set({minutesAgo: e.target.value})}
        />
      </Field>
    </div>
  );
}
