import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { addT1Encoding, missingTuShapes, swapLegacyFonts } from './fonts';

describe('swapLegacyFonts', () => {
  it('swaps charter for XCharter on the same line', () => {
    const src = [String.raw`\documentclass{article}`, String.raw`\usepackage{charter}`, String.raw`\begin{document}x\end{document}`].join('\n');
    const { source, fixes } = swapLegacyFonts(src);
    assert.equal(source.split('\n')[1], String.raw`\usepackage{XCharter}`);
    assert.equal(source.split('\n').length, 3);
    assert.deepEqual(
      fixes.map((f) => [f.line, f.font]),
      [[2, 'charter']],
    );
  });

  it('handles options and keeps the rest of the line', () => {
    const { source } = swapLegacyFonts(String.raw`\usepackage[sc]{mathpazo} % Palatino`);
    assert.match(source, /^\\usepackage\{fontspec\}\\setmainfont\{texgyrepagella\}.* % Palatino$/);
  });

  it('ignores commented-out packages and unknown ones', () => {
    const src = String.raw`% \usepackage{charter}` + '\n' + String.raw`\usepackage{enumitem}`;
    assert.deepEqual(swapLegacyFonts(src), { source: src, fixes: [] });
  });
});

describe('missingTuShapes / addT1Encoding', () => {
  it('finds families that lost a shape', () => {
    const log = "LaTeX Font Warning: Font shape `TU/bch/b/n' undefined\nFont shape `TU/bch/m/n' undefined";
    assert.deepEqual(missingTuShapes(log), ['bch']);
  });

  it('adds T1 right after \\documentclass without new lines', () => {
    const r = addT1Encoding('% cv\n' + String.raw`\documentclass[10pt]{article}` + '\n' + String.raw`\begin{document}`, 'bch')!;
    assert.equal(r.source, '% cv\n' + String.raw`\documentclass[10pt]{article}\usepackage[T1]{fontenc}` + '\n' + String.raw`\begin{document}`);
    assert.equal(r.fix.line, 2);
  });
});
