import type {InferGetServerSidePropsType} from 'next';
import {useMemo} from 'react';
import {AdminPage} from '../../../Components/admin/AdminPage';
import {formatCount, formatDateTime} from '../../../Components/admin/format';
import {
  EmptyRow,
  PageHeader,
  Section,
  Stat,
  Stats,
  TextLink,
} from '../../../Components/admin/parts';
import {
  MapCell,
  MapHead,
  SplitView,
  toMapSites,
  useMapSelection,
} from '../../../Components/admin/split';
import {AlertCheck, Messages} from '../../../Components/admin/support';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../Components/admin/ui/table';
import {adminPage} from '../../../server/admin/page';
import {prisma} from '../../../server/db';
import {
  getSiteDetail,
  type SiteDetail,
} from '../../../Services/Admin/LookupService';

export const getServerSideProps = adminPage(ctx =>
  getSiteDetail(prisma, String(ctx.params?.id)),
);

export default function SitePage(
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) {
  return (
    <AdminPage title="Site" page={props} split>
      {site => <Site site={site} />}
    </AdminPage>
  );
}

function Site({site}: {site: SiteDetail}) {
  const {selectedId, onSelect, rowProps, cellProps} = useMapSelection(site);
  const map = useMemo(
    () => ({
      sites: toMapSites([site], site.shapes),
      items: site.alerts.map(a => ({
        id: a.id,
        siteId: site.id,
        label: formatDateTime(a.eventDate),
        note: `${a.detectedBy} · ${a.confidence} confidence`,
        href: `/alert/${a.id}`,
        fires: [a],
      })),
    }),
    [site],
  );

  return (
    <SplitView map={{...map, selectedId, onSelect}}>
      <PageHeader
        title={site.name ?? 'Unnamed site'}
        description={
          site.owner ? (
            <>
              Owned by{' '}
              <TextLink href={`/admin/users/${site.owner.id}`}>
                {site.owner.email}
              </TextLink>
            </>
          ) : (
            'No owner'
          )
        }
      />
      <Stats compact>
        <Stat label="Monitoring" value={site.monitored ? 'On' : 'Off'} />
        <Stat
          label="Alerts"
          value={site.stopAlertUntil ? 'Paused' : 'Not paused'}
          note={
            site.stopAlertUntil
              ? `Until ${formatDateTime(site.stopAlertUntil)}`
              : undefined
          }
        />
        <Stat
          label="Detection area"
          value={`${formatCount(Math.round(site.areaKm2))} km²`}
        />
        <Stat
          label="Shape"
          value={site.type}
          note={`Added via ${site.origin}`}
        />
      </Stats>
      <AlertCheck reasons={site.reasons} />

      <Section title="Recent fire alerts" description="The last 25.">
        <Table>
          <TableHeader>
            <TableRow>
              <MapHead />
              <TableHead>Detected</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Confidence</TableHead>
              <TableHead className="text-right">Distance</TableHead>
              <TableHead>Processed</TableHead>
              <TableHead>Public page</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {site.alerts.length === 0 && (
              <EmptyRow columns={7}>No fire alerts for this site.</EmptyRow>
            )}
            {site.alerts.map(a => (
              <TableRow key={a.id} {...rowProps(a.id)}>
                <MapCell
                  {...cellProps(a.id)}
                  label={`alert of ${formatDateTime(a.eventDate)}`}
                />
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(a.eventDate)}
                </TableCell>
                <TableCell>{a.detectedBy}</TableCell>
                <TableCell>{a.confidence}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {a.distance === 0
                    ? 'Inside'
                    : `${(a.distance / 1000).toFixed(1)} km`}
                </TableCell>
                <TableCell>{a.isProcessed ? 'Yes' : 'No'}</TableCell>
                <TableCell>
                  <TextLink href={`/alert/${a.id}`}>Open</TextLink>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <Messages messages={site.messages} />
    </SplitView>
  );
}
