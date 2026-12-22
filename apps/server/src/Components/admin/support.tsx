// Parts shared by the user and site look up pages.
import {CircleAlert, CircleCheck} from 'lucide-react';
import {type UserDetail} from '../../Services/Admin/LookupService';
import {channelName, formatDateTime} from './format';
import {EmptyRow, Section, TextLink} from './parts';
import {Badge} from './ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

export function AlertCheck({reasons}: {reasons: string[]}) {
  const ok = reasons.length === 0;
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <Section title="Can alerts arrive?">
      {ok ? (
        <p className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-success" aria-hidden="true" />
          Yes, the settings look right. Check the messages below for delivery.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {reasons.map(r => (
            <li key={r} className="flex items-center gap-2">
              <Icon className="h-4 w-4 text-destructive" aria-hidden="true" />
              {r}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const STATUS = {
  delivered: {label: 'Delivered', variant: 'success'},
  notSent: {label: 'Not sent', variant: 'destructive'},
  waiting: {label: 'Waiting', variant: 'warning'},
} as const;

export function Messages({messages}: {messages: UserDetail['messages']}) {
  return (
    <Section title="Recent messages" description="The last 25.">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Created</TableHead>
            <TableHead>Site</TableHead>
            <TableHead>Channel</TableHead>
            <TableHead>To</TableHead>
            <TableHead>Result</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {messages.length === 0 && (
            <EmptyRow columns={5}>No messages yet.</EmptyRow>
          )}
          {messages.map(m => (
            <TableRow key={m.id}>
              <TableCell className="whitespace-nowrap">
                {formatDateTime(m.createdAt)}
              </TableCell>
              <TableCell>
                <TextLink href={`/admin/sites/${m.siteId}`}>
                  {m.siteName ?? 'Unnamed site'}
                </TextLink>
              </TableCell>
              <TableCell>{channelName(m.method)}</TableCell>
              <TableCell className="break-all">{m.destination}</TableCell>
              <TableCell>
                <Badge variant={STATUS[m.status].variant}>
                  {STATUS[m.status].label}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
