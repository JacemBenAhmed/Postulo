import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { after, before, describe, it, mock } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { openDb } from './db';

let app: FastifyInstance;
let cookie = '';
const realFetch = globalThis.fetch;

const cookieOf = (res: { cookies: { name: string; value: string }[] }) => {
  const c = res.cookies.find((c) => c.name === 'postulo_session');
  return c ? `postulo_session=${c.value}` : '';
};
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

before(async () => {
  app = await buildApp({ db: openDb(':memory:'), secret: randomBytes(32), version: 'test', logger: false });
  const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'Jane Doe', email: 'apps@example.com', password: 'password123' } });
  cookie = cookieOf(r);
});
after(async () => {
  globalThis.fetch = realFetch;
  await app.close();
});

describe('applications and stats', () => {
  it('creates an applied application dated today with a follow-up in 7 days', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/applications',
      headers: { cookie },
      payload: { company: 'Northwind', role: 'Backend Dev', status: 'applied', jobDescription: 'Python, FastAPI' },
    });
    assert.equal(res.statusCode, 201);
    const a = res.json().application;
    assert.equal(a.appliedAt, day());
    assert.equal(a.followUpAt, day(7));
  });

  it('computes stats from real applications', async () => {
    await app.inject({ method: 'POST', url: '/api/applications', headers: { cookie }, payload: { company: 'Helio', role: 'Frontend', status: 'saved' } });
    const list = (await app.inject({ method: 'GET', url: '/api/applications', headers: { cookie } })).json().items;
    const helio = list.find((x: { company: string }) => x.company === 'Helio');
    const patched = await app.inject({ method: 'PATCH', url: `/api/applications/${helio.id}`, headers: { cookie }, payload: { status: 'interview' } });
    assert.equal(patched.json().application.followUpAt, null);

    const stats = (await app.inject({ method: 'GET', url: '/api/stats', headers: { cookie } })).json();
    assert.equal(stats.total, 2);
    assert.equal(stats.byStatus.applied, 1);
    assert.equal(stats.byStatus.interview, 1);
    assert.equal(stats.sentToday, 1);
    assert.equal(stats.responseRate, 50);
    assert.equal(stats.dailyGoal, 3);
    assert.equal(stats.streakDays, 1);
  });

  it('exports the tracker as CSV', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/applications/export.csv', headers: { cookie } });
    assert.match(String(res.headers['content-type']), /text\/csv/);
    assert.match(res.body, /Northwind,Backend Dev/);
  });

  it("refuses another user's application", async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'X', email: 'x2@example.com', password: 'password123' } });
    const id = (await app.inject({ method: 'GET', url: '/api/applications', headers: { cookie } })).json().items[0].id;
    const res = await app.inject({ method: 'GET', url: `/api/applications/${id}`, headers: { cookie: cookieOf(r) } });
    assert.equal(res.statusCode, 404);
  });
});

describe('profile and templates', () => {
  it('saves the profile and uses its daily goal', async () => {
    const put = await app.inject({ method: 'PUT', url: '/api/profile', headers: { cookie }, payload: { headline: 'Backend developer', dailyGoal: 5, defaultLanguage: 'en' } });
    assert.equal(put.statusCode, 200);
    const stats = (await app.inject({ method: 'GET', url: '/api/stats', headers: { cookie } })).json();
    assert.equal(stats.dailyGoal, 5);
  });

  it('lists templates and creates a CV from one', async () => {
    const t = (await app.inject({ method: 'GET', url: '/api/templates', headers: { cookie } })).json();
    assert.equal(t.layouts.length, 8);
    assert.ok(t.presets.some((p: { id: string }) => p.id === 'country-de'));
    assert.ok(['classic', 'modern', 'french'].every((id) => t.presets.some((p: { id: string }) => p.id === id)));
    const cv = (await app.inject({ method: 'POST', url: '/api/cvs', headers: { cookie }, payload: { title: 'FR', templateId: 'french' } })).json().cv;
    assert.ok(cv.source.includes('Expérience professionnelle'));
    const de = await app.inject({
      method: 'POST',
      url: '/api/cvs',
      headers: { cookie },
      payload: { title: 'DE', template: { layout: 'timeline', country: 'de', language: 'de', photo: true } },
    });
    assert.ok(de.json().cv.source.includes('Persönliche Daten'));
    const countries = (await app.inject({ method: 'GET', url: '/api/countries', headers: { cookie } })).json().items;
    assert.ok(countries.length >= 30);
  });
});

describe('emails', () => {
  it('sends application, profile, CV and saved example to the ai-service and stores the email', async () => {
    const ex = await app.inject({
      method: 'POST',
      url: '/api/email-examples',
      headers: { cookie },
      payload: { name: 'My style', language: 'en', body: 'Hi Paul,\n\nHere is my CV for the role. Happy to talk this week.\n\nBest,\nJane' },
    });
    assert.equal(ex.statusCode, 201);
    const items = (await app.inject({ method: 'GET', url: '/api/applications', headers: { cookie } })).json().items;
    const northwind = items.find((x: { company: string }) => x.company === 'Northwind');

    let sent: Record<string, unknown> = {};
    globalThis.fetch = mock.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ result: { subject: 'S', body: 'B', provider: 'gemini' }, keyEvents: [] }), { status: 200 });
    }) as typeof fetch;

    const res = await app.inject({
      method: 'POST',
      url: '/api/emails/generate',
      headers: { cookie },
      payload: { applicationId: northwind.id, language: 'en', kind: 'application', exampleId: ex.json().example.id },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(sent.company, 'Northwind');
    assert.equal(sent.jobDescription, 'Python, FastAPI');
    assert.match(String(sent.example), /Happy to talk/);
    assert.equal((sent.candidate as { headline: string }).headline, 'Backend developer');
    assert.ok(String(sent.cvLatex).includes('documentclass'));

    const history = (await app.inject({ method: 'GET', url: `/api/emails?applicationId=${northwind.id}`, headers: { cookie } })).json().items;
    assert.equal(history.length, 1);
    assert.equal(history[0].subject, 'S');
  });

  it('needs a company and a role when no application is chosen', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/emails/generate', headers: { cookie }, payload: { language: 'fr' } });
    assert.equal(res.statusCode, 400);
  });
});
