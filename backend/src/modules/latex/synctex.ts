import { gunzipSync } from 'node:zlib';

/**
 * Minimal SyncTeX reader: "which line of main.tex produced this spot of the PDF?"
 * Positions are kept in PDF points (1/72 in) from the TOP-LEFT of the page, the same space the
 * frontend sends clicks in.
 */
export interface SyncBox {
  page: number;
  line: number;
  x: number;
  y: number; // baseline
  w: number;
  h: number; // above baseline
  d: number; // below baseline
}

export interface SyncIndex {
  boxes: SyncBox[];
}

/** Record: kind tag,line(,column):h,v(:W,H,D) — see the SyncTeX file format. */
const RECORD = /^([[(hvxkg$])(\d+),(\d+)(?:,-?\d+)?:(-?\d+),(-?\d+)(?::(-?\d+),(-?\d+),(-?\d+))?/;

export function parseSynctex(gz: Buffer): SyncIndex {
  const text = gunzipSync(gz).toString('utf8');
  const lines = text.split(/\r?\n/);
  let unit = 1;
  let mag = 1000;
  let xOff = 0;
  let yOff = 0;
  const mainTags = new Set<string>();
  const boxes: SyncBox[] = [];
  let page = 0;

  for (const l of lines) {
    if (l.startsWith('Input:')) {
      // Input:<tag>:<path> — keep the tags of main.tex only (packages have their own)
      const [, tag, path] = /^Input:(\d+):(.*)$/.exec(l) ?? [];
      if (tag && path && /(^|[\\/])main\.tex$/i.test(path.trim())) mainTags.add(tag);
      continue;
    }
    if (l.startsWith('Unit:')) unit = Number(l.slice(5)) || 1;
    else if (l.startsWith('Magnification:')) mag = Number(l.slice(14)) || 1000;
    else if (l.startsWith('X Offset:')) xOff = Number(l.slice(9)) || 0;
    else if (l.startsWith('Y Offset:')) yOff = Number(l.slice(9)) || 0;
    else if (l.startsWith('{')) page = Number(l.slice(1)) || page;
    else {
      const m = RECORD.exec(l);
      if (!m || !mainTags.has(m[2]!)) continue;
      const line = Number(m[3]);
      if (!line) continue;
      const f = (unit * (mag / 1000)) / 65536 * (72 / 72.27); // sp → PDF points
      boxes.push({
        page,
        line,
        x: (Number(m[4]) + xOff) * f,
        y: (Number(m[5]) + yOff) * f,
        w: m[6] ? Math.abs(Number(m[6])) * f : 0,
        h: m[7] ? Number(m[7]) * f : 0,
        d: m[8] ? Number(m[8]) * f : 0,
      });
    }
  }
  return { boxes };
}

/**
 * Line under a click. Prefers the smallest box containing the point (the most specific
 * element); otherwise the nearest record on that page, weighting vertical distance more,
 * since lines of text are wide and short.
 */
export function lineAt(index: SyncIndex, page: number, x: number, y: number): number | null {
  let best: SyncBox | null = null;
  let bestArea = Infinity;
  let near: SyncBox | null = null;
  let nearDist = Infinity;
  for (const b of index.boxes) {
    if (b.page !== page) continue;
    // Skip page / paragraph containers (e.g. the whole page belongs to \end{document}):
    // only line-sized boxes point at the code someone means when clicking.
    if (b.h + b.d > 40) continue;
    const top = b.y - b.h;
    const bottom = b.y + b.d;
    if (b.w > 0 && x >= b.x && x <= b.x + b.w && y >= top - 1 && y <= bottom + 1) {
      const area = b.w * Math.max(1, b.h + b.d);
      if (area < bestArea) {
        bestArea = area;
        best = b;
      }
    }
    const dx = x < b.x ? b.x - x : b.w > 0 && x > b.x + b.w ? x - (b.x + b.w) : 0;
    const dy = y < top ? top - y : y > bottom ? y - bottom : 0;
    const dist = dx + dy * 3;
    if (dist < nearDist) {
      nearDist = dist;
      near = b;
    }
  }
  return (best ?? (nearDist < 90 ? near : null))?.line ?? null;
}
