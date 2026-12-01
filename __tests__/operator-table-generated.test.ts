import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalOperatorTable, type CanonicalOperatorTable } from '../scripts/canonical-table.js';

const TABLE_PATH = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'canonical-operators.json');
const checkedIn = JSON.parse(readFileSync(TABLE_PATH, 'utf8')) as CanonicalOperatorTable;

/** The operators whose entry in `file` is not what the module sources generate from it. */
function drift(file: CanonicalOperatorTable): string[] {
  const regenerated = canonicalOperatorTable(file.operators, file.generated);
  return [...new Set([...Object.keys(regenerated.operators), ...Object.keys(file.operators)])]
    .filter((name) => JSON.stringify(regenerated.operators[name]) !== JSON.stringify(file.operators[name]))
    .sort();
}

/**
 * The operator table is generated from the module sources (`pnpm --filter @almadar/std run generate:operators`), never
 * edited by hand: the checked-in file is exactly what the generator writes, apart from its `generated` stamp.
 */
describe('canonical-operators.json is only ever generated', () => {
  it('every operator entry is the one the module sources generate', () => {
    expect(drift(checkedIn)).toEqual([]);
  });

  it('the whole file, key order included, is the generated text', () => {
    const regenerated = canonicalOperatorTable(checkedIn.operators, checkedIn.generated);
    expect(JSON.stringify(checkedIn, null, 2)).toBe(JSON.stringify(regenerated, null, 2));
  });

  it('control: an option added to the file by hand is drift', () => {
    const edited = JSON.parse(JSON.stringify(checkedIn)) as CanonicalOperatorTable;
    const commit = edited.operators['kernel/commit'];
    commit.params = [...(commit.params ?? []), { name: 'handAdded', type: 'string' }];
    expect(drift(edited)).toEqual(['kernel/commit']);
  });
});
