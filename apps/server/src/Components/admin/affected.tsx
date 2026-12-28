import {type AffectedSite} from '../../Services/Admin/affected';
import {TextLink} from './parts';
import {HoverCard, HoverDetails} from './ui/hover-card';
import {TableCell} from './ui/table';

/** Two table cells: the affected site and its owner, details on hover. */
export function AffectedCells({site}: {site: AffectedSite}) {
  const {owner} = site;
  return (
    <>
      <TableCell>
        <HoverCard
          content={
            <HoverDetails
              rows={[
                ['Monitoring', site.monitored ? 'On' : 'Off'],
                ['Type', site.type],
                ['Added from', site.origin],
              ]}
            />
          }>
          <TextLink href={`/admin/sites/${site.id}`}>
            {site.name ?? 'Unnamed site'}
          </TextLink>
        </HoverCard>
      </TableCell>
      <TableCell>
        {owner ? (
          <HoverCard
            content={
              <HoverDetails
                rows={[
                  ['Email', owner.email],
                  ['Plan', owner.plan],
                ]}
              />
            }>
            <TextLink href={`/admin/users/${owner.id}`}>
              {/* Without a name, the start of the email is the best label. */}
              {owner.name?.trim() || owner.email.split('@')[0]}
            </TextLink>
          </HoverCard>
        ) : (
          <span className="text-muted-foreground">No owner</span>
        )}
      </TableCell>
    </>
  );
}
