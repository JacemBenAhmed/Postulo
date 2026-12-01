#!/usr/bin/env node
/**
 * Installs Tectonic (a self-contained LaTeX engine) into backend/tools/tectonic/.
 * It downloads the official release from GitHub; LaTeX packages are fetched on the first compile.
 * Usage: npm run setup:latex
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** backend/tools */
const TOOLS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'tools');

const dir = join(TOOLS_DIR, 'tectonic');
const bin = join(dir, process.platform === 'win32' ? 'tectonic.exe' : 'tectonic');

if (existsSync(bin)) {
  console.log(`Tectonic already installed: ${bin}`);
  process.exit(0);
}

const targets = {
  'win32-x64': 'x86_64-pc-windows-msvc',
  'linux-x64': 'x86_64-unknown-linux-musl',
  'linux-arm64': 'aarch64-unknown-linux-musl',
  'darwin-x64': 'x86_64-apple-darwin',
  'darwin-arm64': 'aarch64-apple-darwin',
};
const target = targets[`${process.platform}-${process.arch}`];
if (!target) {
  console.error(`No Tectonic build for ${process.platform}-${process.arch}. Install a LaTeX distribution (MiKTeX / TeX Live) instead.`);
  process.exit(1);
}

console.log('Finding the latest Tectonic release…');
const rel = await fetch('https://api.github.com/repos/tectonic-typesetting/tectonic/releases/latest', {
  headers: { 'User-Agent': 'postulo-setup', Accept: 'application/vnd.github+json' },
});
if (!rel.ok) {
  console.error(`GitHub answered ${rel.status}. Try again later, or install Tectonic yourself and set LATEX_ENGINE in .env.`);
  process.exit(1);
}
const release = await rel.json();
const asset = release.assets.find((a) => a.name.includes(target) && /\.(zip|tar\.gz)$/.test(a.name));
if (!asset) {
  console.error(`No asset for ${target} in ${release.tag_name}.`);
  process.exit(1);
}

console.log(`Downloading ${asset.name} (${(asset.size / 1e6).toFixed(1)} MB)…`);
const res = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'postulo-setup' } });
if (!res.ok) {
  console.error(`Download failed: ${res.status}`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
const archive = join(dir, asset.name);
writeFileSync(archive, Buffer.from(await res.arrayBuffer()));

// Extract. On Windows use the built-in bsdtar (it reads .zip; Git's GNU tar does not), or
// PowerShell as a fallback. Relative name + cwd, since some tar builds read "C:\..." as a host.
function extract() {
  if (process.platform === 'win32') {
    const winTar = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    if (existsSync(winTar)) return spawnSync(winTar, ['-xf', asset.name], { cwd: dir, stdio: 'inherit' });
    return spawnSync(
      'powershell',
      ['-NoProfile', '-Command', `Expand-Archive -Force -LiteralPath '${asset.name}' -DestinationPath .`],
      { cwd: dir, stdio: 'inherit' },
    );
  }
  return spawnSync('tar', ['-xf', asset.name], { cwd: dir, stdio: 'inherit' });
}
const r = extract();
rmSync(archive, { force: true });
if (r.status !== 0 || !existsSync(bin)) {
  console.error('Could not extract the archive.');
  process.exit(1);
}
if (process.platform !== 'win32') chmodSync(bin, 0o755);
console.log(`Tectonic ${release.tag_name} installed: ${bin}`);
console.log('The first compile downloads LaTeX packages (about 1 minute), later ones take a few seconds.');
