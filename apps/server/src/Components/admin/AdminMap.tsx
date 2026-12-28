import {type Feature, type FeatureCollection, type Position} from 'geojson';
import {type StyleSpecification} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {useEffect, useMemo, useRef, useState} from 'react';
import Map, {
  FullscreenControl,
  Layer,
  NavigationControl,
  ScaleControl,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import mapStyle from '../../data/mapStyleOutput.json';
import {type SiteShape} from '../../Services/Admin/SiteShapeService';
import {generateIncidentPolygon} from '../FireIncident/incidentBoundaryUtils';
import {TextLink} from './parts';
import {Button} from './ui/button';

export interface MapSite {
  id: string;
  name: string | null;
  shape?: SiteShape;
}

/** One alert, or one incident with all of its fires. */
export interface MapItem {
  id: string;
  siteId: string;
  label: string;
  note: string;
  href: string;
  fires: {latitude: number; longitude: number}[];
}

export interface AdminMapProps {
  sites: MapSite[];
  items: MapItem[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Lets a click on a site border select the site. */
  selectSites?: boolean;
  /** Draws the outline around the fires of the selected item. */
  outline?: boolean;
  /** Shown on the map, for example when not all fires are drawn. */
  note?: string;
}

const FIRE = '#e86f56';
const SELECTED = '#c1432f';
const POINT_SITE = '#4f4f4f';
const FIT = {padding: 56, maxZoom: 13};

type Bounds = [number, number, number, number];

function boundsOf(positions: Position[]): Bounds | null {
  if (positions.length === 0) return null;
  const box: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lng, lat] of positions as [number, number][]) {
    box[0] = Math.min(box[0], lng);
    box[1] = Math.min(box[1], lat);
    box[2] = Math.max(box[2], lng);
    box[3] = Math.max(box[3], lat);
  }
  return box;
}

function shapePositions(shape: SiteShape | undefined): Position[] {
  if (!shape) return [];
  if (shape.type === 'Point') return [shape.coordinates];
  if (shape.type === 'Polygon') return shape.coordinates.flat();
  return shape.coordinates.flat(2);
}

const firePositions = (item: MapItem): Position[] =>
  item.fires.map(f => [f.longitude, f.latitude]);

const collection = (features: Feature[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features,
});

export default function AdminMap({
  sites,
  items,
  selectedId,
  onSelect,
  selectSites = false,
  outline = false,
  note,
}: AdminMapProps) {
  const map = useRef<MapRef>(null);
  const [failed, setFailed] = useState(false);
  const [hovering, setHovering] = useState(false);
  // Below xl the page scrolls over the map, so scrolling must not zoom it.
  const [cooperative] = useState(
    () => !window.matchMedia('(min-width: 1280px)').matches,
  );

  const item = items.find(i => i.id === selectedId);
  const site = sites.find(s => s.id === (item?.siteId ?? selectedId));

  const siteData = useMemo(
    () =>
      collection(
        sites.flatMap(({id, shape}) =>
          shape
            ? [{type: 'Feature', properties: {id}, geometry: shape} as const]
            : [],
        ),
      ),
    [sites],
  );
  const fireData = useMemo(
    () =>
      collection(
        items.flatMap(i =>
          firePositions(i).map(
            coordinates =>
              ({
                type: 'Feature',
                properties: {id: i.id},
                geometry: {type: 'Point', coordinates},
              } as const),
          ),
        ),
      ),
    [items],
  );
  const outlineData = useMemo(
    () => (outline && item ? generateIncidentPolygon(item.fires) : null),
    [outline, item],
  );

  const allBounds = useMemo(
    () =>
      boundsOf([
        ...sites.flatMap(s => shapePositions(s.shape)),
        ...items.flatMap(firePositions),
      ]),
    [sites, items],
  );
  const bounds = useMemo(
    () =>
      boundsOf([
        ...shapePositions(site?.shape),
        ...(item ? firePositions(item) : []),
      ]) ?? allBounds,
    [site, item, allBounds],
  );

  const fit = () => {
    if (bounds) map.current?.fitBounds(bounds, FIT);
  };
  useEffect(() => {
    if (bounds) map.current?.fitBounds(bounds, FIT);
  }, [bounds]);

  if (!bounds || failed) {
    return (
      <p className="flex h-full items-center justify-center px-6 text-center text-muted-foreground">
        {failed
          ? 'The map could not be loaded. The tables still work.'
          : 'Nothing to show on the map.'}
      </p>
    );
  }

  const isSelected = ['==', ['get', 'id'], selectedId ?? ''];
  const isSelectedSite = ['==', ['get', 'id'], site?.id ?? ''];
  const onClick = (e: MapLayerMouseEvent) => {
    const hit = e.features?.[0]?.properties.id as string | undefined;
    if (hit) onSelect(hit);
  };

  return (
    <div id="admin-map" className="relative h-full w-full bg-muted">
      <Map
        ref={map}
        initialViewState={{bounds, fitBoundsOptions: FIT}}
        mapStyle={mapStyle as unknown as StyleSpecification}
        style={{width: '100%', height: '100%'}}
        cooperativeGestures={cooperative}
        cursor={hovering ? 'pointer' : 'grab'}
        interactiveLayerIds={
          selectSites
            ? ['admin-fires', 'admin-site-points', 'admin-site-fill']
            : ['admin-fires']
        }
        onLoad={fit}
        onClick={onClick}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        onError={e => {
          // No target means the map itself could not start, such as no WebGL.
          // Single tiles can fail too, and those can be ignored.
          if (!e.target) setFailed(true);
        }}>
        <Source id="admin-sites" type="geojson" data={siteData}>
          <Layer
            id="admin-site-fill"
            type="fill"
            filter={['!=', ['geometry-type'], 'Point']}
            paint={{
              'fill-color': FIRE,
              'fill-opacity': ['case', isSelectedSite, 0.2, 0.1] as never,
            }}
          />
          <Layer
            id="admin-site-line"
            type="line"
            filter={['!=', ['geometry-type'], 'Point']}
            paint={{
              'line-color': FIRE,
              'line-width': ['case', isSelectedSite, 3, 1.5] as never,
            }}
          />
          <Layer
            id="admin-site-points"
            type="circle"
            filter={['==', ['geometry-type'], 'Point']}
            paint={{
              'circle-color': POINT_SITE,
              'circle-radius': ['case', isSelectedSite, 6, 4] as never,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1.5,
            }}
          />
        </Source>
        {outlineData && (
          <Source id="admin-outline" type="geojson" data={outlineData}>
            <Layer
              id="admin-outline-line"
              type="line"
              beforeId="admin-fires"
              paint={{
                'line-color': SELECTED,
                'line-width': 2,
                'line-dasharray': [2, 2],
              }}
            />
          </Source>
        )}
        <Source id="admin-fires" type="geojson" data={fireData}>
          <Layer
            id="admin-fires"
            type="circle"
            layout={{
              'circle-sort-key': ['case', isSelected, 1, 0] as never,
            }}
            paint={{
              'circle-color': ['case', isSelected, SELECTED, FIRE] as never,
              'circle-radius': ['case', isSelected, 8, 6] as never,
              'circle-opacity': item
                ? (['case', isSelected, 1, 0.5] as never)
                : 1,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1.5,
            }}
          />
        </Source>
        <NavigationControl />
        <FullscreenControl containerId="admin-map" />
        <ScaleControl />
      </Map>

      <div className="pointer-events-none absolute left-3 right-14 top-3 flex flex-col items-start gap-2">
        {(item || site) && (
          <div
            role="status"
            className="pointer-events-auto max-w-full rounded-lg border bg-card p-3 shadow-md">
            <p className="break-words font-bold text-heading">
              {item?.label ?? site?.name ?? 'Unnamed site'}
            </p>
            {item && (
              <p className="text-xs text-muted-foreground">{item.note}</p>
            )}
            <div className="mt-2 flex items-center gap-3 text-xs">
              <TextLink href={item?.href ?? `/admin/sites/${site?.id ?? ''}`}>
                {item ? 'Open public page' : 'Open site'}
              </TextLink>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onSelect(null)}>
                Show all
              </Button>
            </div>
          </div>
        )}
        {note && (
          <p className="rounded-md border bg-card px-2 py-1 text-xs text-muted-foreground">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
