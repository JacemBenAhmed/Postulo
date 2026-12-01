import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import type { LatexProblem } from '../../contracts';
import { addT1Encoding, missingTuShapes, swapLegacyFonts, type FontFix } from './fonts';
import { parseSynctex, type SyncIndex } from './synctex';
import { config } from '../../config';

/* ----------------------------------------------------------------------------
   Finding a LaTeX engine
   Order: LATEX_ENGINE env → tools/tectonic (installed by `npm run setup:latex`)
          → tectonic on PATH → pdflatex on PATH (MiKTeX / TeX Live).
   -------------------------------------------------------------------------- */
export type EngineKind = 'tectonic' | 'pdflatex';
export interface Engine {
  kind: EngineKind;
  path: string;
}

const exe = (name: string) => (process.platform === 'win32' ? `${name}.exe` : name);

function onPath(name: string): string | null {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    const p = join(dir, exe(name));
    if (existsSync(p)) return p;
  }
  return null;
}

let cached: Engine | null | undefined;

export function findEngine(): Engine | null {
  if (cached !== undefined) return cached;
  const explicit = config.latexEngine;
  if (explicit && existsSync(explicit)) {
    cached = { kind: /pdflatex/i.test(explicit) ? 'pdflatex' : 'tectonic', path: explicit };
  } else {
    const local = join(config.toolsDir, 'tectonic', exe('tectonic'));
    const tectonic = existsSync(local) ? local : onPath('tectonic');
    const pdflatex = tectonic ? null : onPath('pdflatex');
    cached = tectonic ? { kind: 'tectonic', path: tectonic } : pdflatex ? { kind: 'pdflatex', path: pdflatex } : null;
  }
  return cached;
}

/** Forget the cached engine (e.g. right after `npm run setup:latex`). */
export const resetEngine = () => {
  cached = undefined;
};

/* ----------------------------------------------------------------------------
   Compiling
   -------------------------------------------------------------------------- */
export type CompileResult =
  | { ok: true; pdf: Buffer; engine: EngineKind; ms: number; sync: SyncIndex | null; fixes: FontFix[] }
  | { ok: false; reason: 'no_engine' | 'error' | 'timeout'; problems: LatexProblem[]; log: string };

/** Max compiles at once: LaTeX is CPU-heavy and the first Tectonic run downloads packages. */
const MAX_PARALLEL = 2;
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

function run(cmd: string, args: string[], cwd: string, timeoutMs: number) {
  return new Promise<{ code: number | null; out: string; timedOut: boolean }>((resolve) => {
    const child = spawn(cmd, args, { cwd, windowsHide: true });
    let out = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (e) => {
      out += String(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, out, timedOut });
    });
  });
}

/** Problems from the TeX log ("! message" … "l.12") and Tectonic's "error: main.tex:12: message". */
export function parseProblems(log: string): LatexProblem[] {
  const problems: LatexProblem[] = [];
  const lines = log.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const tect = /^(?:error|warning): .*?main\.tex:(\d+): (.+)$/.exec(l);
    if (tect && l.startsWith('error')) {
      problems.push({ line: Number(tect[1]), message: tect[2]!.trim() });
      continue;
    }
    if (l.startsWith('! ')) {
      let line: number | null = null;
      for (let j = i + 1; j < Math.min(i + 12, lines.length); j++) {
        const m = /^l\.(\d+)/.exec(lines[j]!);
        if (m) {
          line = Number(m[1]);
          break;
        }
      }
      problems.push({ line, message: l.slice(2).trim() });
    }
  }
  // Same problem reported by both the log and Tectonic: keep one.
  const seen = new Set<string>();
  return problems.filter((p) => {
    const k = `${p.line}|${p.message.replace(/\.$/, '')}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

type RunOutcome =
  | { ok: true; pdf: Buffer; log: string; sync: SyncIndex | null }
  | { ok: false; reason: 'error' | 'timeout'; log: string };

/** A file written next to main.tex (e.g. photo.jpg). The caller checks the name. */
export interface ExtraFile {
  name: string;
  data: Uint8Array;
}

async function runOnce(engine: Engine, source: string, timeoutMs: number, files: ExtraFile[]): Promise<RunOutcome> {
  const dir = await mkdtemp(join(tmpdir(), 'postulo-tex-'));
  try {
    await writeFile(join(dir, 'main.tex'), source, 'utf8');
    for (const f of files) await writeFile(join(dir, f.name), f.data);
    const args =
      engine.kind === 'tectonic'
        ? ['--keep-logs', '--synctex', '--chatter', 'minimal', '--untrusted', 'main.tex']
        : ['-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape', '-synctex=1', 'main.tex'];
    const { code, out, timedOut } = await run(engine.path, args, dir, timeoutMs);
    const texLog = await readFile(join(dir, 'main.log'), 'utf8').catch(() => '');
    const log = `${out}\n${texLog}`.trim();
    if (timedOut) return { ok: false, reason: 'timeout', log };
    const pdf = await readFile(join(dir, 'main.pdf')).catch(() => null);
    if (code !== 0 || !pdf) return { ok: false, reason: 'error', log };
    // SyncTeX lets a click in the PDF jump to its line; optional, never fails the compile.
    const gz = await readFile(join(dir, 'main.synctex.gz')).catch(() => null);
    let sync: SyncIndex | null = null;
    try {
      sync = gz ? parseSynctex(gz) : null;
    } catch {
      sync = null;
    }
    return { ok: true, pdf, log, sync };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function compileLatex(source: string, files: ExtraFile[] = [], timeoutMs = 180_000): Promise<CompileResult> {
  const engine = findEngine();
  if (!engine) return { ok: false, reason: 'no_engine', problems: [], log: '' };

  return slot(async () => {
    const started = Date.now();
    // XeTeX: legacy font packages lose their bold (see fonts.ts). Swap them before compiling.
    let text = source;
    const fixes: FontFix[] = [];
    if (engine.kind === 'tectonic') {
      const swapped = swapLegacyFonts(source);
      text = swapped.source;
      fixes.push(...swapped.fixes);
    }
    let out = await runOnce(engine, text, timeoutMs, files);

    // A font we don't know still lost its shapes: compile once more in T1 encoding.
    if (out.ok && engine.kind === 'tectonic') {
      const missing = missingTuShapes(out.log);
      const t1 = missing.length ? addT1Encoding(text, missing.join(', ')) : null;
      if (t1) {
        const retry = await runOnce(engine, t1.source, timeoutMs, files);
        if (retry.ok && missingTuShapes(retry.log).length < missing.length) {
          out = retry;
          fixes.push(t1.fix);
        }
      }
    }

    if (out.ok) {
      return { ok: true, pdf: out.pdf, engine: engine.kind, ms: Date.now() - started, sync: out.sync, fixes };
    }
    if (out.reason === 'timeout') return { ok: false, reason: 'timeout', problems: [], log: out.log.slice(-8000) };
    const problems = parseProblems(out.log);
    return {
      ok: false,
      reason: 'error',
      problems: problems.length ? problems : [{ line: null, message: 'LaTeX stopped with an error. See the log.' }],
      log: out.log.slice(-8000),
    };
  });
}
