// The split pages: tables on the left, a map of the same rows on the right.
import {MapPin} from 'lucide-react';
import dynamic from 'next/dynamic';
import {useRouter} from 'next/router';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {type SiteShape} from '../../Services/Admin/SiteShapeService';
import {type AdminMapProps, type MapSite} from './AdminMap';
import {cn} from './lib/utils';
import {buttonVariants} from './ui/button';
import {TableCell, TableHead} from './ui/table';

// Loaded on demand, so pages without a map do not load MapLibre.
const AdminMap = dynamic(() => import('./AdminMap'), {
  ssr: false,
  loading: () => (
    <p className="flex h-full items-center justify-center text-muted-foreground">
      Loading map
    </p>
  ),
});

const MAP_PANE = 'admin-map-pane';
const rowId = (id: string) => `map-row-${id}`;
/** The halves are side by side from Tailwind's xl. */
const isSideBySide = () => window.matchMedia('(min-width: 1280px)').matches;

/** Fills an AdminPage that has `split` set. */
export function SplitView({
  map,
  children,
}: {
  map: AdminMapProps;
  children: ReactNode;
}) {
  const {asPath} = useRouter();
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pane.current?.scrollTo(0, 0);
  }, [asPath]);

  return (
    <div className="flex flex-col xl:grid xl:h-full xl:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-rows-[minmax(0,1fr)]">
      <section
        id={MAP_PANE}
        aria-label="Map"
        className="relative h-[40vh] min-h-[16rem] border-b bg-muted xl:order-last xl:h-full xl:border-b-0 xl:border-l">
        <AdminMap {...map} />
      </section>
      <div
        ref={pane}
        className="relative min-w-0 px-4 py-6 sm:px-6 xl:overflow-y-auto xl:overscroll-contain">
        {children}
      </div>
    </div>
  );
}

/** The item selected in both the table and the map. New data clears it. */
export function useMapSelection(data: unknown) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shownData, setShownData] = useState(data);
  if (data !== shownData) {
    setShownData(data);
    setSelectedId(null);
  }

  const selectRow = (id: string | null) => {
    setSelectedId(id);
    // On small screens the map can be scrolled out of view.
    if (id)
      document
        .getElementById(MAP_PANE)
        ?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  };

  return {
    selectedId,
    /** For the map: also brings the matching row into view. */
    onSelect: (id: string | null) => {
      setSelectedId(id);
      if (id && isSideBySide())
        document
          .getElementById(rowId(id))
          ?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
    },
    /** For the <TableRow> of an item. Links and buttons in it keep working. */
    rowProps: (id: string) => ({
      id: rowId(id),
      className: cn(
        'cursor-pointer',
        id === selectedId && 'bg-accent hover:bg-accent',
      ),
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        if (!(e.target as Element).closest('a, button')) selectRow(id);
      },
    }),
    cellProps: (id: string) => ({
      selected: id === selectedId,
      onToggle: () => selectRow(id === selectedId ? null : id),
    }),
  };
}

/** Each site once, with its border. */
export function toMapSites(
  sites: {id: string; name: string | null}[],
  shapes: Record<string, SiteShape>,
): MapSite[] {
  return sites
    .filter((s, i) => sites.findIndex(other => other.id === s.id) === i)
    .map(({id, name}) => ({id, name, shape: shapes[id]}));
}

export function MapHead() {
  return (
    <TableHead className="w-8 pr-0">
      <span className="sr-only">Map</span>
    </TableHead>
  );
}

/** First cell of a row: the keyboard way to show it on the map. */
export function MapCell({
  selected,
  onToggle,
  label,
}: {
  selected: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <TableCell className="w-8 pr-0">
      <button
        type="button"
        title="Show on map"
        aria-label={`Show ${label} on map`}
        aria-pressed={selected}
        onClick={onToggle}
        className={cn(
          buttonVariants({variant: 'ghost', size: 'sm'}),
          'h-7 w-7 px-0',
          selected ? 'text-primary-strong' : 'text-muted-foreground',
        )}>
        <MapPin aria-hidden="true" />
      </button>
    </TableCell>
  );
}
