import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { after, before, describe, it, mock } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { openDb, type Db } from './db';
import { docxToText } from './lib/docx';
import { isPrivateAddress } from './lib/safe-fetch';
import { setSnapshotBackgroundCompile } from './modules/cvs/documents';
import { extractJob } from './modules/jobs/extract';

/**
 * Master profile, gap report, snapshots, duplicates, follow-up sequence, insights, cover letters,
 * account recovery, export/deletion, imports, sharing, calendar feed, usage and caching.
 */
let app: FastifyInstance;
let db: Db;
let cookie = '';
const realFetch = globalThis.fetch;

const cookieOf = (res: { cookies: { name: string; value: string }[] }) => {
  const c = res.cookies.find((c) => c.name === 'postulo_session');
  return c ? `postulo_session=${c.value}` : '';
};
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const CV = String.raw`\documentclass{article}
\begin{document}
\section*{Experience}
Backend developer at Acme. Built REST APIs in Python and PostgreSQL.
\section*{Skills}
Python, Docker, k8s
\end{document}
`;

/** Answers every ai-service call with `result`, and records the bodies sent. */
function mockAi(result: unknown, sent: Record<string, unknown>[] = []) {
  globalThis.fetch = mock.fn(async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), ...JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify({ result, keyEvents: [{ provider: 'gemini', status: 'valid', message: null }] }), { status: 200 });
  }) as typeof fetch;
  return sent;
}

const req = (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown, c = cookie) =>
  app.inject({ method, url, headers: { cookie: c }, ...(payload !== undefined ? { payload: payload as object } : {}) });

before(async () => {
  setSnapshotBackgroundCompile(false);
  db = openDb(':memory:');
  app = await buildApp({ db, secret: randomBytes(32), version: 'test', logger: false });
  const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'Jane Doe', email: 'jane@example.com', password: 'password123' } });
  cookie = cookieOf(r);
});
after(async () => {
  globalThis.fetch = realFetch;
  await app.close();
});

describe('master profile', () => {
  it('creates, edits, lists and deletes entries', async () => {
    const created = await req('POST', '/api/profile/items', { kind: 'project', title: 'Event pipeline', skills: ['Kafka', 'Python'], bullets: ['Processed 2M events/day'] });
    assert.equal(created.statusCode, 201, created.body);
    const id = created.json().item.id;
    const patched = await req('PATCH', `/api/profile/items/${id}`, { organization: 'Side project' });
    assert.equal(patched.json().item.organization, 'Side project');
    assert.deepEqual(patched.json().item.skills, ['Kafka', 'Python']);
    const list = (await req('GET', '/api/profile/items')).json().items;
    assert.equal(list.length, 1);
    const tmp = (await req('POST', '/api/profile/items', { kind: 'skill', title: 'Temp' })).json().item;
    assert.equal((await req('DELETE', `/api/profile/items/${tmp.id}`)).statusCode, 200);
    assert.equal((await req('GET', '/api/profile/items')).json().items.length, 1);
  });

  it('imports a CV with AI for review, then saves in bulk', async () => {
    const sent = mockAi({ items: [{ kind: 'skill', title: 'Go' }, { kind: 'nope', title: 'x' }], provider: 'gemini', model: 't' });
    const res = await req('POST', '/api/profile/import', { text: 'Backend developer with Go and Python experience. '.repeat(3) });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().items.map((i: { title: string }) => i.title), ['Go']);
    assert.match(String(sent[0]!.url), /\/v1\/profile\/extract$/);
    const bulk = await req('POST', '/api/profile/items/bulk', { items: res.json().items });
    assert.equal(bulk.statusCode, 201);
    assert.equal(bulk.json().items.length, 2);
  });

  it('sends the profile to the AI when tailoring, minus skills marked "learning"', async () => {
    await req('POST', '/api/profile/items', { kind: 'skill', title: 'Rust', level: 'learning' });
    const sent = mockAi({ latex: CV, changes: ['x'], unchanged: false, provider: 'gemini', model: 't' });
    await req('POST', '/api/cvs/ai-edit', { source: CV, jobDescription: 'We need Kafka. '.repeat(5) });
    assert.match(String(sent[0]!.profile), /Event pipeline/);
    assert.doesNotMatch(String(sent[0]!.profile), /Rust/);
  });
});

describe('applications: gaps, snapshots, duplicates, follow-ups', () => {
  let appId = '';
  let cvId = '';

  before(async () => {
    cvId = (await req('POST', '/api/cvs', { title: 'Main', source: CV })).json().cv.id;
    const analysis = { company: 'Northwind', role: 'Backend', location: null, remote: null, seniority: null, contract: null, salary: null, language: 'en', summary: null, mustHave: ['Python', 'Kafka', 'Kubernetes'], niceToHave: ['Terraform'], keywords: ['Postgres'] };
    const res = await req('POST', '/api/applications', { company: 'Northwind SAS', role: 'Backend Developer', cvId, analysis, jobDescription: 'Python Kafka Kubernetes' });
    appId = res.json().application.id;
  });

  it('reports each requirement as in the CV, only in the profile, or missing', async () => {
    const { report } = (await req('GET', `/api/applications/${appId}/gaps`)).json();
    const status = Object.fromEntries(report.items.map((i: { term: string; status: string }) => [i.term, i.status]));
    assert.equal(status.Python, 'in_cv');
    assert.equal(status.Kubernetes, 'in_cv'); // "k8s" in the CV: synonym
    assert.equal(status.Postgres, 'in_cv'); // "PostgreSQL"
    assert.equal(status.Kafka, 'in_profile'); // the Event pipeline project
    assert.equal(status.Terraform, 'missing');
  });

  it('"I have it" adds the skill to the profile; "skip" is remembered', async () => {
    await req('POST', '/api/gaps/decision', { term: 'Terraform', decision: 'have' });
    let { report } = (await req('GET', `/api/applications/${appId}/gaps`)).json();
    let tf = report.items.find((i: { term: string }) => i.term === 'Terraform');
    assert.equal(tf.status, 'in_profile');
    assert.equal(tf.decision, 'have');
    await req('POST', '/api/gaps/decision', { term: 'Terraform', decision: 'learning' });
    report = (await req('GET', `/api/applications/${appId}/gaps`)).json().report;
    tf = report.items.find((i: { term: string }) => i.term === 'Terraform');
    assert.equal(tf.status, 'missing'); // learning: not claimable
    assert.equal(tf.decision, 'learning');
  });

  it('freezes the CV when the application is sent, and keeps it after the CV changes', async () => {
    assert.equal((await req('GET', `/api/applications/${appId}/snapshots`)).json().items.length, 0);
    await req('PATCH', `/api/applications/${appId}`, { status: 'applied' });
    const snaps = (await req('GET', `/api/applications/${appId}/snapshots`)).json().items;
    assert.equal(snaps.length, 1);
    await req('PATCH', `/api/cvs/${cvId}`, { source: CV.replace('Acme', 'Globex') });
    const snap = (await req('GET', `/api/snapshots/${snaps[0].id}`)).json().snapshot;
    assert.match(snap.source, /Acme/);
    // Manual versions from the editor.
    const manual = await req('POST', `/api/cvs/${cvId}/snapshots`, { note: 'Before big rewrite' });
    assert.equal(manual.statusCode, 201);
    assert.equal((await req('GET', `/api/cvs/${cvId}/snapshots`)).json().items.length, 2);
  });

  it('finds duplicates by company (ignoring legal suffixes) and similar role', async () => {
    const same = (await req('GET', '/api/applications/duplicates?company=northwind&role=Backend%20developer%20(H/F)')).json().items;
    assert.equal(same[0].kind, 'same_role');
    const other = (await req('GET', '/api/applications/duplicates?company=Northwind&role=Sales%20manager')).json().items;
    assert.equal(other[0].kind, 'same_company');
    assert.equal((await req('GET', '/api/applications/duplicates?company=Globex')).json().items.length, 0);
  });

  it('follows the profile sequence for follow-ups', async () => {
    const a = (await req('GET', `/api/applications/${appId}`)).json().application;
    assert.equal(a.followUpAt, day(7));
    const once = (await req('POST', `/api/applications/${appId}/follow-up-sent`)).json().application;
    assert.equal(once.followUpCount, 1);
    assert.equal(once.followUpAt, day(7));
    const twice = (await req('POST', `/api/applications/${appId}/follow-up-sent`)).json().application;
    assert.equal(twice.followUpAt, null); // sequence [7, 7] done
  });

  it('suggests closing applications with no answer after the last follow-up', async () => {
    const old = (await req('POST', '/api/applications', { company: 'Initech', role: 'Dev', status: 'applied', appliedAt: day(-40) })).json().application;
    await req('POST', `/api/applications/${old.id}/follow-up-sent`);
    await req('POST', `/api/applications/${old.id}/follow-up-sent`);
    const stats = (await req('GET', '/api/stats')).json();
    assert.ok(stats.toClose.some((x: { id: string }) => x.id === old.id));
  });

  it('a PATCH changes only the fields sent (Zod defaults must not reset the others)', async () => {
    const res = await req('PATCH', `/api/applications/${appId}`, { notes: 'Called the recruiter' });
    assert.equal(res.json().application.status, 'applied');
    const task = (await req('POST', '/api/tasks', { title: 'Prep', kind: 'interview', remindBefore: 120, dueAt: new Date(Date.now() + 86_400_000).toISOString() })).json().task;
    const done = (await req('PATCH', `/api/tasks/${task.id}`, { done: true })).json().task;
    assert.equal(done.kind, 'interview');
    assert.equal(done.remindBefore, 120);
  });

  it('stores offers and salary', async () => {
    const res = await req('PATCH', `/api/applications/${appId}`, { status: 'offer', salary: '55–60k€', offer: { baseSalary: 58000, currency: 'EUR', remoteDays: 2, rating: 4 } });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().application.offer.baseSalary, 58000);
    assert.equal(res.json().application.salary, '55–60k€');
  });

  it('computes insights from results', async () => {
    const ins = (await req('GET', '/api/insights')).json();
    assert.ok(ins.sent >= 2);
    assert.equal(ins.positive, 1);
    assert.ok(Array.isArray(ins.tips) && ins.tips.length > 0);
    assert.ok(ins.byWeekday.length >= 1);
  });

  it('writes a cover letter as a LaTeX document styled like the CV', async () => {
    const sent = mockAi({ subject: 'Backend Developer', salutation: 'Dear team,', paragraphs: ['I built APIs & tools at 100%.', 'Second.'], closing: 'Kind regards,', provider: 'gemini', model: 't' });
    const res = await req('POST', `/api/applications/${appId}/cover-letter`, {});
    assert.equal(res.statusCode, 201, res.body);
    const letter = res.json().cv;
    assert.equal(letter.kind, 'letter');
    assert.match(letter.source, /\\begin\{document\}/);
    assert.match(letter.source, /APIs \\& tools at 100\\%/); // escaped
    assert.equal(sent[0]!.company, 'Northwind SAS');
    const cvs = (await req('GET', '/api/cvs')).json().items;
    assert.ok(cvs.some((c: { kind: string }) => c.kind === 'letter'));
  });
});

describe('account recovery, export and deletion', () => {
  it('gives recovery codes at sign-up, and one code resets a forgotten password, once', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'Sam', email: 'sam@example.com', password: 'password123' } });
    const codes: string[] = r.json().recoveryCodes;
    assert.equal(codes.length, 8);
    assert.match(codes[0]!, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    const wrong = await app.inject({ method: 'POST', url: '/api/auth/recover', payload: { email: 'sam@example.com', code: 'aaaa-bbbb-cccc', password: 'new-password-1' } });
    assert.equal(wrong.statusCode, 400);
    // Case and dashes don't matter.
    const ok = await app.inject({ method: 'POST', url: '/api/auth/recover', payload: { email: 'sam@example.com', code: codes[0]!.toUpperCase().replace(/-/g, ' '), password: 'new-password-1' } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().codesLeft, 7);
    const again = await app.inject({ method: 'POST', url: '/api/auth/recover', payload: { email: 'sam@example.com', code: codes[0], password: 'other-password' } });
    assert.equal(again.statusCode, 400);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'sam@example.com', password: 'new-password-1' } });
    assert.equal(login.statusCode, 200);
    // Another user's code does not work.
    const other = await app.inject({ method: 'POST', url: '/api/auth/recover', payload: { email: 'jane@example.com', code: codes[1], password: 'hijacked-pass' } });
    assert.equal(other.statusCode, 400);
  });

  it('makes new recovery codes with the password; the old ones stop working', async () => {
    assert.equal((await req('POST', '/api/account/recovery-codes', { password: 'nope' })).statusCode, 400);
    const first = (await req('POST', '/api/account/recovery-codes', { password: 'password123' })).json().recoveryCodes;
    const second = (await req('POST', '/api/account/recovery-codes', { password: 'password123' })).json().recoveryCodes;
    assert.equal((await req('GET', '/api/account/recovery-codes')).json().left, 8);
    const old = await app.inject({ method: 'POST', url: '/api/auth/recover', payload: { email: 'jane@example.com', code: first[0], password: 'new-password-1' } });
    assert.equal(old.statusCode, 400);
    const res = await app.inject({ method: 'POST', url: '/api/auth/recover', payload: { email: 'jane@example.com', code: second[0], password: 'new-password-1' } });
    assert.equal(res.statusCode, 200);
    cookie = cookieOf(res);
  });

  it('changes the password with the current one', async () => {
    const bad = await req('POST', '/api/account/password', { current: 'wrong', password: 'another-pass-2' });
    assert.equal(bad.statusCode, 400);
    const ok = await req('POST', '/api/account/password', { current: 'new-password-1', password: 'another-pass-2' });
    assert.equal(ok.statusCode, 200);
    cookie = cookieOf(ok);
  });

  it('exports everything except keys and password', async () => {
    const res = await req('GET', '/api/account/export');
    assert.equal(res.statusCode, 200);
    const data = res.json();
    assert.equal(data.user.email, 'jane@example.com');
    assert.ok(data.applications.length >= 2);
    assert.ok(data.profileItems.length >= 2);
    assert.doesNotMatch(res.body, /password_hash|ciphertext/);
  });

  it('deletes the account and all its data with the password', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { name: 'Del', email: 'del@example.com', password: 'password123' } });
    const c = cookieOf(r);
    await req('POST', '/api/applications', { company: 'X', role: 'Y' }, c);
    assert.equal((await req('DELETE', '/api/account', { password: 'nope' }, c)).statusCode, 400);
    assert.equal((await req('DELETE', '/api/account', { password: 'password123' }, c)).statusCode, 200);
    assert.equal((await req('GET', '/api/auth/me', undefined, c)).statusCode, 401);
    const left = db.prepare("SELECT COUNT(*) AS n FROM applications WHERE company = 'X'").get() as { n: number };
    assert.equal(left.n, 0);
  });
});

describe('imports', () => {
  it('reads the text of a .docx', () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>Jane Doe</w:t></w:r></w:p><w:p><w:r><w:t>R&amp;D engineer</w:t><w:tab/><w:t>2024</w:t></w:r></w:p></w:body></w:document>';
    assert.equal(docxToText(zip('word/document.xml', Buffer.from(xml))), 'Jane Doe\nR&D engineer\t2024');
    assert.throws(() => docxToText(zip('other.xml', Buffer.from('x'))));
  });

  it('reads a job from schema.org JobPosting data', () => {
    const html = `<html><head><title>Jobs</title><script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [{ '@type': 'Organization' }, { '@type': 'JobPosting', title: 'Data Engineer', description: '&lt;p&gt;Build pipelines with Spark and Airflow for our analytics platform. You will own ingestion.&lt;/p&gt;', hiringOrganization: { name: 'Acme' }, jobLocation: { address: { addressLocality: 'Lyon', addressCountry: 'FR' } } }],
    })}</script></head><body>nav</body></html>`;
    const job = extractJob('https://jobs.example/1', html);
    assert.equal(job.source, 'json-ld');
    assert.equal(job.company, 'Acme');
    assert.equal(job.location, 'Lyon, FR');
    assert.match(job.text, /Build pipelines with Spark/);
    assert.doesNotMatch(job.text, /<p>/);
  });

  it('falls back to the page text', () => {
    const job = extractJob('https://x.example', '<html><head><title>Dev</title><style>.a{}</style></head><body><nav>menu</nav><main><h1>Backend dev</h1><ul><li>Node.js</li><li>SQL</li></ul></main></body></html>');
    assert.equal(job.source, 'html');
    assert.match(job.text, /Backend dev\n+- Node\.js\n- SQL/);
    assert.doesNotMatch(job.text, /menu|\.a\{/);
  });

  it('refuses private addresses (SSRF)', async () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) assert.ok(isPrivateAddress(ip), ip);
    for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.ok(!isPrivateAddress(ip), ip);
    const res = await req('POST', '/api/jobs/fetch', { url: 'http://127.0.0.1:4000/api/health' });
    assert.equal(res.statusCode, 422);
    const local = await req('POST', '/api/jobs/fetch', { url: 'http://localhost/' });
    assert.equal(local.statusCode, 422);
  });
});

describe('sharing, calendar, usage, caching', () => {
  it('shares a CV by link until the link is turned off', async () => {
    const cvId = (await req('GET', '/api/cvs')).json().items.find((c: { kind: string }) => c.kind === 'cv').id;
    const share = (await req('POST', `/api/cvs/${cvId}/shares`)).json().share;
    const meta = await app.inject({ method: 'GET', url: `/api/public/cv/${share.token}` });
    assert.equal(meta.json().owner, 'Jane Doe');
    await req('DELETE', `/api/shares/${share.token}`);
    assert.equal((await app.inject({ method: 'GET', url: `/api/public/cv/${share.token}` })).statusCode, 404);
  });

  it('serves the agenda as an iCalendar feed with a private link', async () => {
    await req('POST', '/api/tasks', { title: 'Call Northwind, recruiter', dueAt: new Date(Date.now() + 3_600_000).toISOString(), kind: 'custom' });
    const { url } = (await req('GET', '/api/calendar')).json();
    const path = new URL(url).pathname;
    const feed = await app.inject({ method: 'GET', url: path });
    assert.equal(feed.statusCode, 200);
    assert.match(feed.body, /BEGIN:VCALENDAR/);
    assert.match(feed.body, /SUMMARY:Call Northwind\\, recruiter/);
    const rotated = (await req('POST', '/api/calendar/rotate')).json().url;
    assert.notEqual(rotated, url);
    assert.equal((await app.inject({ method: 'GET', url: path })).statusCode, 404);
  });

  it('counts AI calls per provider and feature', async () => {
    const usage = (await req('GET', '/api/usage')).json();
    const gemini = usage.providers.find((p: { provider: string }) => p.provider === 'gemini');
    assert.ok(gemini.today >= 3);
    assert.ok(usage.byFeature.some((f: { feature: string }) => f.feature === 'cover_letter'));
    assert.equal(usage.days.length, 14);
  });

  it('answers the same job analysis from cache', async () => {
    const sent = mockAi({ company: 'A', role: 'B', mustHave: [], niceToHave: [], keywords: [] });
    const jd = 'We are hiring a backend engineer with Python and SQL experience in Paris.';
    await req('POST', '/api/jobs/analyze', { jobDescription: jd });
    const second = await req('POST', '/api/jobs/analyze', { jobDescription: jd });
    assert.equal(second.json().cached, true);
    assert.equal(sent.length, 1);
  });
});

/** A one-entry ZIP (deflated), like a minimal .docx. */
function zip(name: string, data: Buffer): Buffer {
  const nameBuf = Buffer.from(name);
  const comp = deflateRawSync(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(comp.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  const cdOffset = local.length + nameBuf.length + comp.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBuf.length, 12);
  end.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, nameBuf, comp, central, nameBuf, end]);
}
