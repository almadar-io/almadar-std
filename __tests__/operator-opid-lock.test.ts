import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CanonicalOperatorTable } from '../scripts/canonical-table.js';

const STD_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const table = JSON.parse(readFileSync(join(STD_ROOT, 'canonical-operators.json'), 'utf8')) as CanonicalOperatorTable;
const lock = JSON.parse(readFileSync(join(STD_ROOT, 'opid-lock.json'), 'utf8')) as { next: number; ids: Record<string, number> };

describe('operator opIds are append-only', () => {
  it('no operator id differs from the lock', () => {
    const changed = Object.entries(table.operators)
      .filter(([name, entry]) => lock.ids[name] !== entry.opId)
      .map(([name]) => name);
    expect(changed).toEqual([]);
  });

  it('no id is shared by two names', () => {
    const ids = Object.values(lock.ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every id is below the next id to issue', () => {
    expect(Math.max(...Object.values(lock.ids))).toBeLessThan(lock.next);
    expect(table.opIdNext).toBe(lock.next);
  });
});
