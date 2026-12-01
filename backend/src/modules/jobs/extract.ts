import type { FetchedJob } from '../../contracts';

/**
 * A job offer page → its text. Most job boards and ATS (Welcome to the Jungle, Indeed, Greenhouse,
 * Lever, Workday, company career pages) describe the offer as schema.org JobPosting JSON-LD for
 * Google Jobs: that is used first. Otherwise the readable text of the page.
 */
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç' };

export const decodeEntities = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

export function htmlToText(html: string): string {
  const text = html
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|h[1-6]|ul|ol|tr|header|footer)>/gi, '\n')
    .replace(/<h[1-6][^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(decodeEntities(text)) // some sites double-encode
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter((l, i, a) => l || a[i - 1])
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

type Json = Record<string, unknown>;

function findJobPosting(node: unknown): Json | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findJobPosting(n);
      if (hit) return hit;
    }
    return null;
  }
  const obj = node as Json;
  const type = obj['@type'];
  if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return obj;
  return findJobPosting(obj['@graph']);
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function locationOf(job: Json): string | null {
  const locs = Array.isArray(job.jobLocation) ? job.jobLocation : job.jobLocation ? [job.jobLocation] : [];
  const parts = locs
    .map((l) => {
      const addr = (l as Json)?.address as Json | string | undefined;
      if (typeof addr === 'string') return addr;
      if (!addr) return null;
      const country = typeof addr.addressCountry === 'string' ? addr.addressCountry : str((addr.addressCountry as Json | undefined)?.name);
      return [str(addr.addressLocality), str(addr.addressRegion), country].filter(Boolean).join(', ') || null;
    })
    .filter(Boolean);
  const remote = job.jobLocationType === 'TELECOMMUTE' ? 'Remote' : null;
  return [...new Set([...parts, remote].filter(Boolean))].join(' · ') || null;
}

export function extractJob(url: string, html: string): FetchedJob {
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]!.trim());
    } catch {
      continue;
    }
    const job = findJobPosting(data);
    if (!job) continue;
    const description = htmlToText(decodeEntities(String(job.description ?? '')));
    if (description.length < 80) continue;
    const org = job.hiringOrganization as Json | string | undefined;
    const company = typeof org === 'string' ? org : str(org?.name);
    const title = str(job.title);
    const location = locationOf(job);
    const extras = [
      title && `Job title: ${title}`,
      company && `Company: ${company}`,
      location && `Location: ${location}`,
      str(job.employmentType) && `Contract: ${String(job.employmentType)}`,
    ].filter(Boolean);
    return { url, title, company, location, text: `${extras.join('\n')}\n\n${description}`.trim(), source: 'json-ld' };
  }
  // No structured data: the main content of the page.
  const title = str(decodeEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, ' ') ?? ''));
  const main = /<main[\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<article[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html.replace(/<(nav|header|footer|aside)[\s\S]*?<\/\1>/gi, ' ');
  const text = htmlToText(main);
  return { url, title, company: null, location: null, text: (title ? `${title}\n\n${text}` : text).slice(0, 30_000), source: 'html' };
}
