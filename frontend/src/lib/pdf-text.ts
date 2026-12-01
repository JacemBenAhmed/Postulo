import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { tk } from './i18n';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface TextItem {
  str: string;
  transform: number[];
  width: number;
  hasEOL?: boolean;
}

/**
 * The plain text of a PDF in reading order, as a simple ATS parser extracts it: text items sorted
 * top-to-bottom, then left-to-right, joined into lines. Two-column layouts show up interleaved,
 * which is exactly what the preview is meant to reveal.
 */
export async function pdfToText(data: ArrayBuffer): Promise<{ text: string; pages: number }> {
  const task = pdfjs.getDocument({ data: data.slice(0) });
  const doc = await task.promise;
  const pages: string[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const items = (content.items as TextItem[]).filter((i) => typeof i.str === 'string' && i.str.length > 0);
      // Group by baseline (items within 2.5pt are on the same line).
      const lines: { y: number; parts: { x: number; s: string; end: number }[] }[] = [];
      for (const it of items) {
        const x = it.transform[4]!;
        const y = it.transform[5]!;
        let line = lines.find((l) => Math.abs(l.y - y) < 2.5);
        if (!line) {
          line = { y, parts: [] };
          lines.push(line);
        }
        line.parts.push({ x, s: it.str, end: x + it.width });
      }
      lines.sort((a, b) => b.y - a.y);
      const text = lines
        .map((l) => {
          l.parts.sort((a, b) => a.x - b.x);
          let out = '';
          let lastEnd = -Infinity;
          for (const part of l.parts) {
            const gap = part.x - lastEnd;
            if (out && gap > 1.5 && !out.endsWith(' ') && !part.s.startsWith(' ')) out += gap > 25 ? '   ' : ' ';
            out += part.s;
            lastEnd = part.end;
          }
          return out.trimEnd();
        })
        .join('\n');
      pages.push(text);
      page.cleanup();
    }
    return { text: pages.join('\n\n'), pages: doc.numPages };
  } finally {
    void task.destroy();
  }
}

export interface AtsTextIssue {
  level: 'error' | 'warning' | 'ok';
  /** Translation keys (English). */
  title: string;
  detail: string;
  vars?: Record<string, string | number>;
}

const LIGATURES = /[\ufb00-\ufb06]/g;

/** What a parser would get wrong in this text. */
export function atsTextIssues(text: string, sections: string[]): AtsTextIssue[] {
  const issues: AtsTextIssue[] = [];
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 60) {
    issues.push({
      level: 'error',
      title: tk('Almost no text can be extracted'),
      detail: tk('An ATS sees an empty CV. Text may be drawn as images or vector shapes: use real text.'),
    });
    return issues;
  }
  if (/\(cid:\d+\)|\ufffd/.test(text)) {
    issues.push({
      level: 'error',
      title: tk('Some characters come out garbled'),
      detail: tk('The font has no Unicode map: an ATS reads nonsense. Use a standard font (e.g. Latin Modern, Source Sans, Lato).'),
    });
  }
  const lig = text.match(LIGATURES)?.length ?? 0;
  if (lig > 0) {
    issues.push({
      level: 'warning',
      title: tk('Ligatures in the text ({n})'),
      detail: tk('Letters like "fi" are stored as one symbol, so a keyword such as "profile" may not match. Add \\input{glyphtounicode} and \\pdfgentounicode=1 to the preamble.'),
      vars: { n: lig },
    });
  }
  if (!/[\w.+-]+@[\w-]+\.[\w.-]+/.test(text)) {
    issues.push({
      level: 'error',
      title: tk('No email address in the extracted text'),
      detail: tk('It may be an icon or a link without visible text. Write the address itself.'),
    });
  }
  // Sections should come out in the order they appear in the source.
  const lower = text.toLowerCase();
  const found = sections.map((s) => ({ s, at: lower.indexOf(s.toLowerCase()) })).filter((x) => x.at >= 0);
  if (found.some((x, i) => i > 0 && x.at < found[i - 1]!.at)) {
    issues.push({
      level: 'warning',
      title: tk('Sections come out in a different order'),
      detail: tk('Columns are read across, so parts of the CV get mixed up. For large companies, a one-column template is safer.'),
    });
  }
  const missing = sections.filter((s) => s.length > 2 && !lower.includes(s.toLowerCase()));
  if (missing.length && missing.length < sections.length) {
    issues.push({
      level: 'warning',
      title: tk('Some section titles are not readable'),
      detail: tk('Missing from the extracted text: {list}.'),
      vars: { list: missing.join(', ') },
    });
  }
  if (!issues.length) {
    issues.push({
      level: 'ok',
      title: tk('An ATS can read this PDF'),
      detail: tk('Text, contact details and sections come out cleanly and in order.'),
    });
  }
  return issues;
}
