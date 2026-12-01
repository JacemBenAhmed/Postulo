import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { parseProblems } from './engine';

describe('parseProblems', () => {
  it('reads TeX log errors with their line', () => {
    const log = ['(./main.tex', '! Undefined control sequence.', 'l.12 \textbff', '              {x}', ')'].join('\n');
    assert.deepEqual(parseProblems(log), [{ line: 12, message: 'Undefined control sequence.' }]);
  });

  it('reads Tectonic errors and removes duplicates', () => {
    const log = [
      'error: main.tex:7: Missing $ inserted',
      'error: main.tex:7: Missing $ inserted',
      'warning: main.tex:3: Overfull \hbox',
    ].join('\n');
    assert.deepEqual(parseProblems(log), [{ line: 7, message: 'Missing $ inserted' }]);
  });

  it('keeps an error without a line number', () => {
    assert.deepEqual(parseProblems('! Emergency stop.'), [{ line: null, message: 'Emergency stop.' }]);
  });
});

