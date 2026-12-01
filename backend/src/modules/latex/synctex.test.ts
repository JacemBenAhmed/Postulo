import { strict as assert } from 'node:assert';
import { gzipSync } from 'node:zlib';
import { describe, it } from 'node:test';
import { lineAt, parseSynctex } from './synctex';

// Place records in PDF points: 1 pt = 65536 sp * 72.27 / 72
const sp = (pt: number) => Math.round((pt * 65536 * 72.27) / 72);
const file = [
  'SyncTeX Version:1',
  'Input:1:C:\\tmp\\main.tex',
  'Input:2:C:\\tex\\article.cls',
  'Unit:1',
  'X Offset:0',
  'Y Offset:0',
  'Content:',
  '{1',
  `[1,56:0,${sp(842)}:${sp(595)},${sp(842)},0`, // page-sized container (end of document): ignored
  `(1,30:${sp(48)},${sp(165)}:${sp(400)},${sp(8)},${sp(2)}`,
  `(1,34:${sp(60)},${sp(220)}:${sp(300)},${sp(8)},${sp(2)}`,
  `(2,99:${sp(48)},${sp(165)}:${sp(400)},${sp(8)},${sp(2)}`, // from article.cls: ignored
  '}1',
].join('\n');

describe('synctex', () => {
  const index = parseSynctex(gzipSync(file));

  it('keeps only main.tex records', () => {
    assert.ok(index.boxes.every((b) => b.line !== 99));
  });

  it('finds the line under a click, ignoring page containers', () => {
    assert.equal(lineAt(index, 1, 100, 162), 30);
    assert.equal(lineAt(index, 1, 100, 218), 34);
    assert.equal(lineAt(index, 1, 100, 176), 30); // just below line 30: nearest
    assert.equal(lineAt(index, 1, 100, 205), 34); // just above line 34: nearest
  });

  it('returns null far from any text', () => {
    assert.equal(lineAt(index, 1, 500, 700), null);
    assert.equal(lineAt(index, 2, 100, 162), null);
  });
});
