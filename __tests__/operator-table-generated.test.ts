import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalOperatorTable, toCanonicalEntry, type CanonicalOperatorTable } from '../scripts/canonical-table.js';
import { STD_OPERATORS } from '../registry.js';
import { operatorOptionsRust, OPERATOR_OPTIONS_RUST_PATH } from '../scripts/operator-options.js';

const STD_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TABLE_PATH = join(STD_ROOT, 'canonical-operators.json');
const OPTIONS_RUST_PATH = resolve(STD_ROOT, '../..', OPERATOR_OPTIONS_RUST_PATH);
const checkedIn = JSON.parse(readFileSync(TABLE_PATH, 'utf8')) as CanonicalOperatorTable;

function issuedIds(file: CanonicalOperatorTable): Record<string, number> {
  return Object.fromEntries(Object.entries(file.operators).map(([name, entry]) => [name, entry.opId]));
}

/** The operators whose entry in `file` is not what the module sources generate from it. */
function drift(file: CanonicalOperatorTable): string[] {
  const regenerated = canonicalOperatorTable(file.operators, file.generated, issuedIds(file), file.opIdNext);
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
    const regenerated = canonicalOperatorTable(checkedIn.operators, checkedIn.generated, issuedIds(checkedIn), checkedIn.opIdNext);
    expect(JSON.stringify(checkedIn, null, 2)).toBe(JSON.stringify(regenerated, null, 2));
  });

  it('control: an option added to the file by hand is drift', () => {
    const edited = JSON.parse(JSON.stringify(checkedIn)) as CanonicalOperatorTable;
    const commit = edited.operators['kernel/step'];
    commit.params = [...(commit.params ?? []), { name: 'handAdded', type: 'string' }];
    expect(drift(edited)).toEqual(['kernel/step']);
  });
});

/** The kernel's option readers (K6-3) are generated from the same table by the same script, never edited by hand. */
describe('operator_options.rs is only ever generated', () => {
  const generated = operatorOptionsRust(canonicalOperatorTable(checkedIn.operators, checkedIn.generated, issuedIds(checkedIn), checkedIn.opIdNext).operators);

  it('the checked-in Rust readers are the generated text', () => {
    expect(readFileSync(OPTIONS_RUST_PATH, 'utf8')).toBe(generated);
  });

  it('program/open reads exactly the fields its table record declares', () => {
    const record = checkedIn.operators['program/open'].params?.[1]?.type as { fields: Record<string, unknown> };
    const fields = generated.match(/impl ProgramOpenOptions \{\n    pub const OPERATOR[^\n]*\n    pub const FIELDS: &'static \[&'static str\] = &\[([^\]]*)\]/);
    expect(fields?.[1].split(', ').map((name) => JSON.parse(name))).toEqual(Object.keys(record.fields));
  });

  it('control: an option added to the table changes the generated readers', () => {
    const edited = JSON.parse(JSON.stringify(checkedIn)) as CanonicalOperatorTable;
    const record = edited.operators['kernel/step'].params?.[1]?.type as { fields: Record<string, unknown>; optional: string[] };
    record.fields.handAdded = 'string';
    record.optional.push('handAdded');
    const regenerated = operatorOptionsRust(edited.operators);
    expect(regenerated).not.toBe(generated);
    expect(regenerated).toContain('pub hand_added: Option<String>,');
  });
});

/** G-CROSS-1250: an op's `cancelled` emit key and its declared cancelled outcome are one fact, so the emit-key lint and the kernel agree. */
describe('a cancelled emit key is declared by the effect', () => {
  it('every operator lists cancelled in emitKeys exactly when its effect declares cancelled', () => {
    const misfits = Object.entries(checkedIn.operators)
      .filter(([, entry]) => (entry.emitKeys?.includes('cancelled') ?? false) !== (entry.effect?.cancelled === true))
      .map(([name]) => name);
    expect(misfits).toEqual([]);
  });

  it('control: an operator listing cancelled without declaring it is refused by the generator', () => {
    const camera = STD_OPERATORS['browser/camera-capture'];
    const undeclared = { ...camera, effect: camera.effect === undefined ? undefined : { ...camera.effect, cancelled: false } };
    expect(() => toCanonicalEntry('browser/camera-capture', undeclared, 1, undefined)).toThrow('emitKeys lists cancelled exactly when');
  });
});
