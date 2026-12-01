import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { country } from '../countries/data';
import { atsMatch, checkCv, containsTerm, headingLanguage, latexToText } from './check';
import { countryDefaults, renderTemplate } from './templates';

const doc = (preamble: string, body: string) => `\\documentclass[${preamble}]{article}\n\\begin{document}\n${body}\n\\end{document}\n`;
const ids = (r: ReturnType<typeof checkCv>, sev: string) => r.items.filter((i) => i.severity === sev).map((i) => i.id);

describe('country compliance', () => {
  it('US: photo, date of birth and marital status are errors; A4 is a warning', () => {
    const src = doc('a4paper', '\\includegraphics{me.jpg}\n\\section*{Experience}\nDate of birth: 01/02/1995. Married, 2 children. you@x.com +1 555 123 4567');
    const r = checkCv({ source: src, country: country('us') });
    assert.ok(ids(r, 'error').includes('photo'));
    assert.ok(ids(r, 'error').includes('dateOfBirth'));
    assert.ok(ids(r, 'error').includes('maritalStatus'));
    assert.ok(ids(r, 'warning').includes('paper'));
  });

  it('Italy: missing GDPR clause is an error, present is ok', () => {
    const bare = checkCv({ source: doc('a4paper', 'you@x.com'), country: country('it') });
    assert.ok(ids(bare, 'error').includes('clause'));
    const withClause = checkCv({ source: doc('a4paper', 'you@x.com Autorizzo ... Regolamento UE 2016/679 (GDPR).'), country: country('it') });
    assert.ok(ids(withClause, 'ok').includes('clause'));
  });

  it('pages over the maximum is an error', () => {
    const r = checkCv({ source: doc('letterpaper', 'you@x.com'), country: country('us'), pages: 3 });
    assert.ok(ids(r, 'error').includes('pages'));
  });

  it('commented-out lines are ignored', () => {
    const r = checkCv({ source: doc('letterpaper', '% Date of birth: 01/01/1990\nyou@x.com'), country: country('us') });
    assert.ok(!ids(r, 'error').includes('dateOfBirth'));
  });

  it('German headings for Spain are flagged', () => {
    const src = doc('a4paper', '\\section*{Berufserfahrung}\n\\section*{Ausbildung}\n\\section*{Sprachkenntnisse}');
    assert.equal(headingLanguage(['Berufserfahrung', 'Ausbildung']), 'de');
    assert.ok(ids(checkCv({ source: src, country: country('es') }), 'warning').includes('language'));
  });

  it("every country's own template passes its own rules (no errors)", () => {
    for (const id of ['us', 'uk', 'fr', 'de', 'ch', 'it', 'pl', 'ae', 'jp', 'in'] as const) {
      const r = checkCv({ source: renderTemplate(countryDefaults(id)).source, country: country(id), pages: 1 });
      assert.deepEqual(ids(r, 'error'), [], `${id}: ${JSON.stringify(r.items.filter((i) => i.severity === 'error').map((i) => i.title.en))}`);
    }
  });
});

describe('templates', () => {
  it('US template: Letter paper, no photo, no personal data', () => {
    const { source } = renderTemplate(countryDefaults('us'));
    assert.match(source, /letterpaper/);
    assert.match(source, /\\cvphotofalse/);
    assert.doesNotMatch(latexToText(source), /Date of birth|Nationality/);
  });

  it('German template: Persönliche Daten, date of birth, timeline layout', () => {
    const { source } = renderTemplate(countryDefaults('de'));
    assert.match(source, /layout=timeline/);
    assert.match(source, /\\cvsection\{Persönliche Daten\}/);
    assert.match(source, /Geburtsdatum/);
  });

  it('a photo is never rendered for a country that forbids it', () => {
    const { source } = renderTemplate({ ...countryDefaults('uk'), photo: true });
    assert.match(source, /\\cvphotofalse/);
  });
});

describe('ATS keywords', () => {
  it('matches ignoring case, accents and punctuation', () => {
    assert.ok(containsTerm('Built APIs with NodeJS and CI/CD', 'Node.js'));
    assert.ok(containsTerm('Expérience en développement', 'experience en developpement'));
    assert.ok(!containsTerm('React and Redux', 'R'));
    assert.ok(containsTerm('Go, Rust', 'Go'));
  });

  it('matches synonyms both ways', () => {
    assert.ok(containsTerm('Deployed on k8s with Helm', 'Kubernetes'));
    assert.ok(containsTerm('Kubernetes, Docker', 'K8s'));
    assert.ok(containsTerm('Golang and Rust', 'Go'));
    assert.ok(containsTerm('PostgreSQL, Redis', 'Postgres'));
    assert.ok(containsTerm("Bonne maîtrise de l'anglais", 'English'));
    assert.ok(!containsTerm('Java, Spring', 'JavaScript'));
  });

  it('scores must-haves higher', () => {
    const a = { company: null, role: null, location: null, remote: null, seniority: null, contract: null, salary: null, language: null, summary: null, mustHave: ['React'], niceToHave: ['GraphQL'], keywords: ['TypeScript'] };
    const r = atsMatch('React and TypeScript', a, '');
    assert.equal(r.score, Math.round((100 * 5) / 6));
    assert.deepEqual(r.keywords.filter((k) => !k.found).map((k) => k.term), ['GraphQL']);
  });
});
