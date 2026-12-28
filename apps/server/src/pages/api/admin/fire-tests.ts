import {type NextApiRequest, type NextApiResponse} from 'next';
import {z} from 'zod';
import {fireTestsEnabled} from '../../../server/admin/fireTests';
import {getApiAdmin} from '../../../server/admin/requireAdmin';
import {prisma} from '../../../server/db';
import {logger} from '../../../server/logger';
import {
  createFires,
  endFires,
  FireTestError,
  getPeople,
  runStep,
  sendMessages,
} from '../../../Services/Admin/FireTestService';
import {search} from '../../../Services/Admin/LookupService';

// Actions of the fire test pages (/admin/tests).

export const config = {maxDuration: 300};

const id = z.string().min(1).max(100);
const runId = z.string().uuid();

const fire = z.object({
  source: z.string().min(1).max(50),
  confidence: z.enum(['high', 'medium', 'low']),
  count: z.number().int().min(1).max(25),
  minutesAgo: z.number().int().min(0).max(1440),
  place: z.enum(['inside', 'near', 'point']),
  close: z.boolean(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

const bodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('search'),
    query: z.string().trim().min(3).max(200),
  }),
  z.object({action: z.literal('people'), userIds: z.array(id).max(20)}),
  z.object({
    action: z.literal('create'),
    userIds: z.array(id).min(1).max(20),
    siteIds: z.array(id).min(1).max(20),
    fire,
  }),
  z.object({
    action: z.literal('add'),
    runId,
    siteIds: z.array(id).min(1).max(20),
    fire,
  }),
  z.object({
    action: z.literal('step'),
    runId,
    step: z.enum([
      'geo-event-fetcher',
      'site-incident-manager',
      'notification-creator',
    ]),
  }),
  z.object({action: z.literal('end'), runId}),
  z.object({
    action: z.literal('send'),
    runId,
    confirmed: z.literal(true),
    messageIds: z.array(id).min(1).max(5000),
  }),
]);

type Body = z.infer<typeof bodySchema>;

async function handle(body: Body, req: NextApiRequest) {
  switch (body.action) {
    case 'search':
      return {
        users: (await search(prisma, body.query)).users.filter(u => !u.deleted),
      };
    case 'people':
      return getPeople(prisma, body.userIds);
    case 'create':
      return {runId: await createFires(prisma, body)};
    case 'add':
      await createFires(prisma, {...body, userIds: []});
      return {message: 'Fires added. Run geo-event-fetcher next.'};
    case 'step':
      return {message: await runStep(prisma, body.runId, body.step)};
    case 'end':
      return {message: await endFires(prisma, body.runId)};
    case 'send':
      return {
        message: await sendMessages(prisma, body.runId, body.messageIds, req),
      };
  }
}

export default async function fireTests(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!fireTestsEnabled()) return res.status(404).json({error: 'Not found'});

  // The session is a cookie. Other sites cannot send JSON here without a CORS
  // preflight, which this route does not answer, so this stops CSRF.
  if (
    req.method !== 'POST' ||
    !req.headers['content-type']?.startsWith('application/json')
  ) {
    return res.status(405).json({error: 'Send a JSON POST request.'});
  }

  const admin = await getApiAdmin(req);
  if (!admin) {
    return res.status(401).json({error: 'Your session ended. Sign in again.'});
  }

  const body = bodySchema.safeParse(req.body);
  if (!body.success) {
    const issue = body.error.issues[0];
    return res.status(400).json({
      error: issue ? `${issue.path.join('.')}: ${issue.message}` : 'Not valid',
    });
  }

  const {action} = body.data;
  if (action !== 'search' && action !== 'people') {
    logger(`stage=FireTest action=${action} admin_id=${admin.id}`, 'info');
  }
  try {
    return res.status(200).json(await handle(body.data, req));
  } catch (error) {
    if (error instanceof FireTestError) {
      return res.status(400).json({error: error.message});
    }
    const message = error instanceof Error ? error.message : String(error);
    logger(`stage=FireTest action=${action} error=${message}`, 'error');
    return res
      .status(500)
      .json({error: 'Something went wrong. See the server log.'});
  }
}
