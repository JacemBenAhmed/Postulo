import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { after, before, describe, it, mock } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { openDb } from './db';

let app: FastifyInstance;
const db = openDb(':memory:');
const realFetch = globalThis.fetch;

before(async () => {
  app = await buildApp({ db, secret: randomBytes(32), version: 'test', logger: false });
});
after(async () => {
  globalThis.fetch = realFetch;
  await app.close();
});

/** Replace fetch to the ai-service with a canned response. */
function mockProvider(status: number, body: unknown, headers: Record<string, string> = {}) {
  globalThis.fetch = mock.fn(async () => new Response(JSON.stringify(body), { status, headers })) as typeof fetch;
}

const cookieOf = (res: { cookies: { name: string; value: string }[] }) => {
  const c = res.cookies.find((c) => c.name === 'postulo_session');
  return c ? `postulo_session=${c.value}` : '';
};

describe('accounts', () => {
  let cookie = '';

  it('registers and logs in with a session cookie', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { name: 'Jacem', email: 'Jacem@Example.com', password: 'correct horse' },
    });
    assert.equal(res.statusCode, 201);
    assert.equal(res.json().user.email, 'jacem@example.com');
    cookie = cookieOf(res);
    assert.ok(cookie);

    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    assert.equal(me.json().user.name, 'Jacem');
  });

  it('rejects a duplicate email and a short password', async () => {
    const dup = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { name: 'X', email: 'jacem@example.com', password: 'whatever123' },
    });
    assert.equal(dup.statusCode, 409);
    const short = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { name: 'X', email: 'x@example.com', password: 'short' },
    });
    assert.equal(short.statusCode, 400);
    assert.equal(short.json().error.code, 'validation');
  });

  it('refuses a wrong password, then locks after repeated failures', async () => {
    for (let i = 0; i < 8; i++) {
      const r = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'jacem@example.com', password: 'nope' },
      });
      assert.equal(r.statusCode, 401);
    }
    const locked = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'jacem@example.com', password: 'correct horse' },
    });
    assert.equal(locked.statusCode, 429);
  });

  it('logs out and the cookie stops working', async () => {
    await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    assert.equal(me.statusCode, 401);
  });
});

describe('per-user API keys', () => {
  let cookie = '';
  before(async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { name: 'Keys', email: 'keys@example.com', password: 'password123' },
    });
    cookie = cookieOf(res);
  });

  it('requires login', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/keys' });
    assert.equal(res.statusCode, 401);
  });

  it('does not store a key the provider rejects', async () => {
    mockProvider(424, { error: { code: 'ai_invalid_key', message: 'Groq rejected your API key.', provider: 'groq' } });
    const res = await app.inject({
      method: 'PUT',
      url: '/api/keys/groq',
      headers: { cookie },
      payload: { key: 'gsk_wrongwrongwrong' },
    });
    assert.equal(res.statusCode, 424);
    assert.equal(res.json().error.code, 'ai_invalid_key');
    const list = await app.inject({ method: 'GET', url: '/api/keys', headers: { cookie } });
    assert.equal(list.json().keys.length, 0);
  });

  it('stores a working key encrypted and only exposes the last 4 characters', async () => {
    mockProvider(200, { status: 'valid', message: null });
    const secretKey = 'gsk_live_secret_value_1234';
    const res = await app.inject({
      method: 'PUT',
      url: '/api/keys/groq',
      headers: { cookie },
      payload: { key: secretKey },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().key.status, 'valid');
    assert.equal(res.json().key.last4, '1234');
    const list = await app.inject({ method: 'GET', url: '/api/keys', headers: { cookie } });
    assert.ok(!list.body.includes('secret_value'));
    const stored = db.prepare('SELECT ciphertext FROM api_keys').get() as { ciphertext: Uint8Array };
    assert.ok(!Buffer.from(stored.ciphertext).toString('utf8').includes('secret_value'));
  });

  it('marks the key rate-limited when the provider answers 429', async () => {
    mockProvider(200, { status: 'rate_limited', message: 'Groq free-tier rate limit reached. Try again in about 30 seconds.' });
    const res = await app.inject({ method: 'POST', url: '/api/keys/groq/test', headers: { cookie } });
    assert.equal(res.json().key.status, 'rate_limited');
    assert.match(res.json().key.statusMessage, /30 seconds/);
  });

  it('passes AI errors through and stores key events from the ai-service', async () => {
    mockProvider(429, {
      error: { code: 'ai_quota_exceeded', message: 'Your Groq daily quota is used up.', provider: 'groq' },
      keyEvents: [{ provider: 'groq', status: 'quota_exceeded', message: 'Your Groq daily quota is used up.' }],
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/research',
      headers: { cookie },
      payload: { company: 'Northwind' },
    });
    assert.equal(res.statusCode, 429);
    assert.equal(res.json().error.code, 'ai_quota_exceeded');
    const list = await app.inject({ method: 'GET', url: '/api/keys', headers: { cookie } });
    assert.equal(list.json().keys[0].status, 'quota_exceeded');
  });

  it('says the AI service is down when it cannot be reached', async () => {
    globalThis.fetch = mock.fn(async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    const res = await app.inject({
      method: 'POST',
      url: '/api/research',
      headers: { cookie },
      payload: { company: 'Northwind' },
    });
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().error.code, 'ai_service_down');
  });

  it('research without a Gemini or Groq key says which key to add', async () => {
    await app.inject({ method: 'DELETE', url: '/api/keys/groq', headers: { cookie } });
    mockProvider(412, { error: { code: 'ai_no_key', message: 'Add a Google Gemini or Groq API key in Settings → API keys.' } });
    const res = await app.inject({
      method: 'POST',
      url: '/api/research',
      headers: { cookie },
      payload: { company: 'Northwind' },
    });
    assert.equal(res.statusCode, 412);
    assert.equal(res.json().error.code, 'ai_no_key');
  });
});

const TINY_CV = String.raw`\documentclass{article}\begin{document}Hi\end{document}`;

describe('CVs', () => {
  let cookie = '';
  let other = '';
  before(async () => {
    const a = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'Cv', email: 'cv@example.com', password: 'password123' } });
    cookie = cookieOf(a);
    const b = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'Other', email: 'other@example.com', password: 'password123' } });
    other = cookieOf(b);
  });

  it('creates a CV from the template, saves edits, and keeps it private', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/cvs', headers: { cookie }, payload: { title: 'Main CV' } });
    assert.equal(created.statusCode, 201);
    const cv = created.json().cv;
    assert.ok(cv.source.includes(String.raw`\documentclass`));

    const saved = await app.inject({ method: 'PATCH', url: `/api/cvs/${cv.id}`, headers: { cookie }, payload: { source: TINY_CV } });
    assert.equal(saved.statusCode, 200);
    const got = await app.inject({ method: 'GET', url: `/api/cvs/${cv.id}`, headers: { cookie } });
    assert.match(got.json().cv.source, /Hi/);

    const stolen = await app.inject({ method: 'GET', url: `/api/cvs/${cv.id}`, headers: { cookie: other } });
    assert.equal(stolen.statusCode, 404);
    const list = await app.inject({ method: 'GET', url: '/api/cvs', headers: { cookie: other } });
    assert.equal(list.json().items.length, 0);
  });

  it('sends AI edits to the ai-service and returns the result', async () => {
    mockProvider(200, { result: { latex: 'X', changes: ['Shorter summary'], unchanged: false, provider: 'groq', model: 'm' }, keyEvents: [] });
    const res = await app.inject({
      method: 'POST',
      url: '/api/cvs/ai-edit',
      headers: { cookie },
      payload: { source: TINY_CV, instruction: 'shorter' },
    });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json().result.changes, ['Shorter summary']);
  });
});
