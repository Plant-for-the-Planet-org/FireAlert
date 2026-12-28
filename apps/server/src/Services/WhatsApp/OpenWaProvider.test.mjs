// @ts-nocheck: plain JavaScript, run by Node (yarn server test)
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {afterEach, beforeEach, test} from 'node:test';
import {OpenWaProvider} from './OpenWaProvider.ts';

// A small stand-in for OpenWA, so the real HTTP requests are tested.
let server, provider, calls, checkReply, sendReply;

beforeEach(async () => {
  calls = [];
  checkReply = {
    status: 200,
    body: {exists: true, whatsappId: '551187654321@c.us'},
  };
  sendReply = {status: 201, body: {messageId: 'msg-1', timestamp: 1}};
  server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    calls.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: raw && JSON.parse(raw),
    });
    const reply = req.method === 'GET' ? checkReply : sendReply;
    if (!reply) return; // never answers
    res.writeHead(reply.status, {'Content-Type': 'application/json'});
    res.end(JSON.stringify(reply.body));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  provider = new OpenWaProvider({
    baseUrl: `http://127.0.0.1:${server.address().port}/`,
    apiKey: 'test-key',
    sessionId: 'session-1',
    timeoutMs: 200,
  });
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
});

test('looks up the chat id, then sends the alert to it', async () => {
  const result = await provider.send('+5511987654321', {
    id: 'n1',
    message: 'Fire at Site A',
    url: 'https://example.org/incident/1',
  });

  assert.deepEqual(result, {ok: true, messageId: 'msg-1'});
  const [check, send] = calls;
  assert.equal(
    check.url,
    '/api/sessions/session-1/contacts/check/5511987654321',
  );
  assert.equal(check.headers['x-api-key'], 'test-key');
  assert.equal(send.url, '/api/sessions/session-1/messages/send-text');
  assert.equal(send.headers['x-api-key'], 'test-key');
  assert.equal(send.headers['idempotency-key'], 'n1');
  assert.deepEqual(send.body, {
    chatId: '551187654321@c.us',
    text: 'Fire at Site A\n\nhttps://example.org/incident/1',
  });
});

test('does not repeat a link that is already in the message', async () => {
  const url = 'https://example.org/incident/1';
  await provider.send('+491511234567', {message: `Fire. View: ${url}`, url});
  assert.equal(calls[1].body.text, `Fire. View: ${url}`);
});

test('sends a verification code without an idempotency key', async () => {
  await provider.send('+491511234567', {
    authenticationMessage: true,
    otp: '12345',
  });
  assert.match(calls[1].body.text, /12345/);
  assert.equal(calls[1].headers['idempotency-key'], undefined);
});

test('reports a number without WhatsApp and sends nothing', async () => {
  checkReply = {status: 200, body: {exists: false, whatsappId: null}};
  const result = await provider.send('+491511234567', {message: 'Fire'});
  assert.equal(result.reason, 'recipient_unreachable');
  assert.equal(calls.length, 1);
});

for (const status of [400, 401, 403, 404, 409, 500, 503]) {
  test(`HTTP ${status} is a gateway error, never the user's fault`, async () => {
    checkReply = {status, body: {message: 'nope'}};
    const onCheck = await provider.send('+491511234567', {message: 'Fire'});
    assert.equal(onCheck.reason, 'gateway_error');
    assert.match(onCheck.detail, new RegExp(`${status}.*nope`));

    checkReply = {status: 200, body: {exists: true, whatsappId: null}};
    sendReply = {status, body: {message: 'nope'}};
    const onSend = await provider.send('+491511234567', {message: 'Fire'});
    assert.equal(onSend.reason, 'gateway_error');
  });
}

test('a gateway that hangs or is down does not throw', async () => {
  checkReply = null;
  const hangs = await provider.send('+491511234567', {message: 'Fire'});
  assert.equal(hangs.reason, 'gateway_error');

  const down = new OpenWaProvider({
    baseUrl: 'http://127.0.0.1:1',
    apiKey: 'k',
    sessionId: 's',
  });
  const result = await down.send('+491511234567', {message: 'Fire'});
  assert.equal(result.reason, 'gateway_error');
});

test('is only configured with all three settings', () => {
  assert.equal(provider.isConfigured(), true);
  assert.equal(
    new OpenWaProvider({baseUrl: 'http://x', apiKey: 'k'}).isConfigured(),
    false,
  );
});
