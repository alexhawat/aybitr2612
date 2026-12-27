import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { RULES } from '../src/lib/rules.js';

// The spec table is what people read. Keep its expressions equal to the code.
it('lists every rule in spec 03 with the exact expressions from the code', () => {
  const lines = readFileSync('docs/specs/03-rules.md', 'utf8').split('\n');
  for (const rule of RULES) {
    const row = lines.find((line) => line.startsWith(`| ${rule.id} | ${rule.articleId} |`));
    expect(row, rule.id).toBeDefined();
    const cell = row!.split(/(?<!\\)\|/)[5]!.trim();
    const listed = cell === 'None' ? [] : cell.split('<br>').map((part) => part.trim());
    const expected = rule.all.map(
      (pattern) =>
        '`' + pattern.source.replaceAll('|', '\\|') + '`' + (pattern.flags.includes('i') ? ' (i)' : ''),
    );
    expect(listed, rule.id).toEqual(expected);
  }
});
