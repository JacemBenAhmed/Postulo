import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

/**
 * Fetches a public web page for the user (job offers). Guards against SSRF: only http(s) on the
 * standard ports, and every address the name resolves to — checked at connect time, so DNS
 * rebinding can't slip through — must be public. Redirects are followed by hand and checked again.
 */
export class FetchError extends Error {}

const MAX_BYTES = 4_000_000;
const MAX_REDIRECTS = 4;

/** Private, loopback, link-local, multicast and reserved ranges (IPv4 and IPv6). */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped) return isPrivateAddress(mapped[1]!);
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || /^ff/.test(v6) || v6.startsWith('64:ff9b:') || v6.startsWith('2001:db8');
}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return (callback as (e: Error) => void)(err);
    const list = addresses as LookupAddress[];
    const bad = list.find((a) => isPrivateAddress(a.address));
    if (bad || !list.length) return (callback as (e: Error) => void)(new FetchError('This address is not a public website.'));
    if ((options as { all?: boolean }).all) (callback as (e: null, a: LookupAddress[]) => void)(null, list);
    else (callback as (e: null, a: string, f: number) => void)(null, list[0]!.address, list[0]!.family);
  });
};

function check(url: URL) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchError('Only http and https links are supported.');
  if (url.port && !['80', '443'].includes(url.port)) throw new FetchError('Only standard web ports are supported.');
  if (url.username || url.password) throw new FetchError('Links with a login are not supported.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isPrivateAddress(host)) throw new FetchError('This address is not a public website.');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new FetchError('This address is not a public website.');
}

function once(url: URL, timeoutMs: number): Promise<{ status: number; location?: string; body: string; type: string }> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.get(
      url,
      {
        lookup: safeLookup,
        timeout: timeoutMs,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PostuloJobImport/1.0)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Encoding': 'gzip, deflate, br',
          'Accept-Language': 'en,fr;q=0.8',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ status, location: res.headers.location, body: '', type: '' });
        }
        const enc = String(res.headers['content-encoding'] ?? '');
        const stream = enc.includes('br') ? res.pipe(createBrotliDecompress()) : enc.includes('gzip') ? res.pipe(createGunzip()) : enc.includes('deflate') ? res.pipe(createInflate()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on('data', (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            reject(new FetchError('This page is too large.'));
          } else chunks.push(c);
        });
        stream.on('end', () => resolve({ status, body: Buffer.concat(chunks).toString('utf8'), type: String(res.headers['content-type'] ?? '') }));
        stream.on('error', () => reject(new FetchError('Could not read this page.')));
      },
    );
    req.on('timeout', () => req.destroy(new FetchError('The site took too long to answer.')));
    req.on('error', (e) => reject(e instanceof FetchError ? e : new FetchError('Could not reach this site.')));
  });
}

export async function fetchPublicPage(raw: string, timeoutMs = 15_000): Promise<{ url: string; html: string }> {
  let url = new URL(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    check(url);
    const res = await once(url, timeoutMs);
    if (res.location) {
      url = new URL(res.location, url);
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 999) throw new FetchError('This site blocks automatic reading (often LinkedIn). Paste the job description instead.');
    if (res.status >= 400) throw new FetchError(`The page answered with an error (${res.status}).`);
    if (res.type && !/html|xml|text/.test(res.type)) throw new FetchError('This link is not a web page.');
    return { url: url.toString(), html: res.body };
  }
  throw new FetchError('Too many redirects.');
}
