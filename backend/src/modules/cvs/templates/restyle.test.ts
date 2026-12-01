import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { latexToText } from '../check';
import { countryDefaults, renderTemplate } from './index';
import { isPostuloCv, readGroups, restyle } from './restyle';

/** The user's own words: every \cventry / \item / \cvitem line of the body. */
const contentLines = (src: string) =>
  (src.split('\\begin{document}')[1] ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(\\cventry|\\item|\\cvitem|\\cvproject|\\cvtext)/.test(l))
    .sort();

describe('readGroups', () => {
  it('reads nested brace groups', () => {
    assert.deepEqual(readGroups('\\x{a{b}}{c\\}d}', 2, 2), { args: ['a{b}', 'c\\}d'], end: 14 });
  });
});

describe('restyle (instant template switch)', () => {
  const fr = renderTemplate(countryDefaults('fr')).source;

  it('recognises Postulo CVs only', () => {
    assert.ok(isPostuloCv(fr));
    assert.ok(!isPostuloCv('\\documentclass{article}\\begin{document}\\section{X}\\end{document}'));
  });

  it('classic → sidebar → modern keeps every line of content', () => {
    // Edit the CV first, like a user would.
    const edited = fr.replace('Un résultat concret, chiffré si possible.', 'Migré 40 services vers Kubernetes.');
    const side = restyle(edited, { ...countryDefaults('fr'), layout: 'sidebar' }).latex;
    assert.match(side, /\\begin\{paracol\}\{2\}/);
    assert.match(side, /layout=sidebar/);
    const back = restyle(side, { ...countryDefaults('fr'), layout: 'modern' }).latex;
    assert.doesNotMatch(back, /paracol\}\{2\}/);
    assert.deepEqual(contentLines(back), contentLines(edited));
    assert.match(latexToText(back), /Migré 40 services vers Kubernetes/);
    assert.match(back, /\\cvheader\{Prénom Nom\}\{Développeur Full-stack\}\{\\mbox/);
  });

  it('new language translates headings; new country reorders sections', () => {
    const out = restyle(fr, { ...countryDefaults('de'), language: 'de' });
    assert.match(out.latex, /\\cvsection\{Berufserfahrung\}/);
    assert.doesNotMatch(out.latex, /\\cvsection\{Expérience professionnelle\}/);
    assert.ok(out.changes.some((c) => c.includes('Check')));
    // Germany: experience before skills, languages after skills.
    const order = [...out.latex.matchAll(/\\cvsection\{([^}]+)\}/g)].map((m) => m[1]);
    assert.ok(order.indexOf('Berufserfahrung') < order.indexOf('Kenntnisse'));
  });

  it('keeps the closing clause', () => {
    const it = renderTemplate(countryDefaults('it')).source;
    const out = restyle(it, { ...countryDefaults('it'), layout: 'classic' }).latex;
    assert.match(out, /2016\/679/);
  });
});
