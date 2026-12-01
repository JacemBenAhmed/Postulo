/**
 * Font compatibility for XeTeX (Tectonic).
 *
 * Many CVs found online were written for pdfLaTeX and load "legacy" font packages such as
 * `\usepackage{charter}` or `\usepackage{mathpazo}`. Those packages only define fonts in the T1/OT1
 * encodings. XeTeX uses the TU (Unicode) encoding, finds no bold/italic shape for that family and
 * silently substitutes Latin Modern *regular*: every \textbf, \bfseries and section title then
 * comes out in normal weight.
 *
 * Before compiling with XeTeX we swap each such package for an OpenType equivalent that has real
 * bold and italic. Every swap stays on the same line, so error line numbers and click-to-code
 * (SyncTeX) still point at the user's own source. The user's saved file is never modified; the
 * editor shows the swap and offers to apply it to the source.
 */

/** One change made to the source before compiling, so the editor can show it (and apply it). */
export interface FontFix {
  kind: 'font_swap' | 'encoding_fallback';
  /** 1-based line of main.tex. */
  line: number;
  /** Exact text replaced on that line, and its replacement. */
  original: string;
  replacement: string;
  /** Package or font family concerned, for the message. */
  font: string;
}

const otf = (name: string) =>
  `{${name}}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]`;

/** Legacy package → XeTeX-safe replacement (one line, no newline). */
const SWAPS: Record<string, string> = {
  charter: String.raw`\usepackage{XCharter}`,
  mathpazo: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyrepagella'),
  palatino: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyrepagella'),
  tgpagella: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyrepagella'),
  times: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyretermes'),
  mathptmx: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyretermes'),
  tgtermes: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyretermes'),
  bookman: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyrebonum'),
  tgbonum: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyrebonum'),
  newcent: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyreschola'),
  tgschola: String.raw`\usepackage{fontspec}\setmainfont` + otf('texgyreschola'),
  helvet: String.raw`\usepackage{fontspec}\setsansfont` + otf('texgyreheros'),
  tgheros: String.raw`\usepackage{fontspec}\setsansfont` + otf('texgyreheros'),
  avant: String.raw`\usepackage{fontspec}\setsansfont` + otf('texgyreadventor'),
  tgadventor: String.raw`\usepackage{fontspec}\setsansfont` + otf('texgyreadventor'),
  courier: String.raw`\usepackage{fontspec}\setmonofont` + otf('texgyrecursor'),
  tgcursor: String.raw`\usepackage{fontspec}\setmonofont` + otf('texgyrecursor'),
};

const PACKAGE_RE = /\\usepackage\s*(?:\[[^\]\n]*\])?\s*\{\s*([A-Za-z]+)\s*\}/g;

/** Text after a `%` that is not escaped is a comment: leave it alone. */
function codePart(line: string): string {
  const m = /(^|[^\\])%/.exec(line);
  return m ? line.slice(0, m.index + m[1]!.length) : line;
}

/** Swap legacy font packages for XeTeX-safe ones, line by line. */
export function swapLegacyFonts(source: string): { source: string; fixes: FontFix[] } {
  const lines = source.split('\n');
  const fixes: FontFix[] = [];
  lines.forEach((line, i) => {
    const code = codePart(line);
    let next = code;
    for (const m of code.matchAll(PACKAGE_RE)) {
      const pkg = m[1]!;
      const replacement = SWAPS[pkg];
      if (!replacement) continue;
      next = next.replace(m[0], replacement);
      fixes.push({ kind: 'font_swap', line: i + 1, original: m[0], replacement, font: pkg });
    }
    if (next !== code) lines[i] = next + line.slice(code.length);
  });
  return { source: lines.join('\n'), fixes };
}

/** Families XeTeX reported as missing a bold/italic/regular shape ("Font shape `TU/bch/b/n' undefined"). */
export function missingTuShapes(log: string): string[] {
  const families = new Set<string>();
  for (const m of log.matchAll(/Font shape `TU\/([^/]+)\/[^']*' undefined/g)) families.add(m[1]!);
  return [...families];
}

/**
 * Last resort for a font we have no swap for: compile in T1 encoding, which every legacy font package
 * supports. Inserted right after \documentclass, on the same line.
 */
export function addT1Encoding(source: string, family: string): { source: string; fix: FontFix } | null {
  const m = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/.exec(source);
  if (!m) return null;
  const end = m.index + m[0].length;
  const replacement = `${m[0]}\\usepackage[T1]{fontenc}`;
  const line = source.slice(0, m.index).split('\n').length;
  return {
    source: source.slice(0, m.index) + replacement + source.slice(end),
    fix: { kind: 'encoding_fallback', line, original: m[0], replacement, font: family },
  };
}
