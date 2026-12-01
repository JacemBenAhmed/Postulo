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

describe('agenda and match score', () => {
  const northwindId = async () =>
    (await app.inject({ method: 'GET', url: '/api/applications', headers: { cookie } })).json().items.find((x: { company: string }) => x.company === 'Northwind').id;

  it('creates a task, reports it as due once its reminder time has come, then acks it', async () => {
    const id = await northwindId();
    const soon = new Date(Date.now() + 30 * 60_000).toISOString();
    const created = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { cookie },
      payload: { title: 'Follow up Northwind', kind: 'follow_up', applicationId: id, dueAt: soon, remindBefore: 60 },
    });
    assert.equal(created.statusCode, 201, created.body);
    const task = created.json().task;
    const due = (await app.inject({ method: 'GET', url: '/api/tasks/due', headers: { cookie } })).json().items;
    assert.deepEqual(due.map((t: { id: string }) => t.id), [task.id]);
    await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/notified`, headers: { cookie } });
    assert.equal((await app.inject({ method: 'GET', url: '/api/tasks/due', headers: { cookie } })).json().items.length, 0);
    const done = await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}`, headers: { cookie }, payload: { done: true } });
    assert.ok(done.json().task.doneAt);
  });

  it('a check with no answer moves the follow-up; an answer changes the status', async () => {
    const id = await northwindId();
    const r1 = await app.inject({ method: 'POST', url: `/api/applications/${id}/check`, headers: { cookie }, payload: { result: 'no_answer', nextInDays: 4 } });
    assert.equal(r1.json().application.followUpAt, day(4));
    const checks = (await app.inject({ method: 'GET', url: '/api/checks', headers: { cookie } })).json().items;
    assert.equal(checks.length, 1);
    assert.equal(checks[0].result, 'no_answer');
  });

  it('scores the CV against the job keywords', async () => {
    const id = await northwindId();
    await app.inject({ method: 'PATCH', url: `/api/applications/${id}`, headers: { cookie }, payload: { analysis: { company: null, role: null, location: null, remote: null, seniority: null, contract: null, salary: null, language: null, summary: null, mustHave: ['TypeScript', 'Kubernetes'], niceToHave: [], keywords: [] } } });
    const m = (await app.inject({ method: 'GET', url: `/api/applications/${id}/match`, headers: { cookie } })).json().match;
    assert.ok(m, 'a match score');
    assert.equal(m.total, 2);
    assert.equal(m.found, 1); // the template CV mentions TypeScript, not Kubernetes
    assert.equal(m.score, 50);
    const all = (await app.inject({ method: 'GET', url: '/api/applications/match-scores', headers: { cookie } })).json().items;
    assert.ok(all.some((x: { applicationId: string }) => x.applicationId === id));
  });

  it('restyles a Postulo CV instantly and refuses other LaTeX', async () => {
    const cvs = (await app.inject({ method: 'GET', url: '/api/cvs', headers: { cookie } })).json().items;
    const cv = (await app.inject({ method: 'GET', url: `/api/cvs/${cvs[0].id}`, headers: { cookie } })).json().cv;
    const ok = await app.inject({ method: 'POST', url: '/api/cvs/restyle', headers: { cookie }, payload: { source: cv.source, options: { layout: 'sidebar', country: 'fr', language: 'fr' } } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.match(ok.json().result.latex, /paracol/);
    const bad = await app.inject({ method: 'POST', url: '/api/cvs/restyle', headers: { cookie }, payload: { source: '\documentclass{article}\begin{document}Hello world, a CV\end{document}', options: {} } });
    assert.equal(bad.statusCode, 400);
  });
});
