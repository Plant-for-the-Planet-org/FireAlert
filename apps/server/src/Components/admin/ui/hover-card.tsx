import {useEffect, useState, type ReactNode} from 'react';

/**
 * Details shown when the trigger is hovered or focused. The card is fixed to
 * the window, so a scrolling table does not cut it off, and it stays inside
 * #admin-root so the admin styles still apply.
 */
export function HoverCard({
  content,
  children,
}: {
  content: ReactNode;
  children: ReactNode;
}) {
  const [position, setPosition] = useState<{top: number; left: number} | null>(
    null,
  );
  const open = (element: HTMLElement) => {
    const {bottom, left} = element.getBoundingClientRect();
    // 18rem is the card width: keep it inside the window.
    setPosition({top: bottom, left: Math.min(left, window.innerWidth - 296)});
  };
  const close = () => setPosition(null);

  useEffect(() => {
    if (!position) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [position]);

  return (
    <span
      className="inline-block"
      onMouseEnter={e => open(e.currentTarget)}
      onMouseLeave={close}
      onFocus={e => open(e.currentTarget)}
      onBlur={close}>
      {children}
      {position && (
        <span
          role="tooltip"
          style={position}
          className="fixed z-50 block w-72 pt-1">
          <span className="block rounded-lg border bg-card p-3 text-left text-xs font-normal text-foreground shadow-md">
            {content}
          </span>
        </span>
      )}
    </span>
  );
}

/** Label and value rows inside a hover card. */
export function HoverDetails({rows}: {rows: [string, string][]}) {
  return (
    <span className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
      {rows.map(([label, value]) => (
        <span key={label} className="contents">
          <span className="text-muted-foreground">{label}</span>
          <span className="break-all">{value}</span>
        </span>
      ))}
    </span>
  );
}
