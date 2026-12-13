// G-STD-613: std-browse's Rasm view runs in the browser on its own view entity and names the list's entity as rowEntity.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ORB = process.env.ORB_BIN ?? 'orb-dev';

function validate(name: string): { status: number | null; out: string } {
  const run = spawnSync(ORB, ['validate', resolve(HERE, 'fixtures', name)], { cwd: HERE, encoding: 'utf8' });
  return { status: run.status, out: `${run.stdout}${run.stderr}` };
}

describe('std-browse Rasm view on a persistent entity', () => {
  it('binds a persistent, non-shared list entity and validates clean', () => {
    const { status, out } = validate('browse-rasm-persistent.lolo');
    expect(out).not.toContain('ORB_T_LOCAL_ON_NON_SHARED_PERSISTENT');
    expect(status).toBe(0);
  });

  it('control: a [client] trait on a persistent, non-shared entity is still refused', () => {
    const { status, out } = validate('browse-rasm-persistent-client.lolo');
    expect(status).not.toBe(0);
    expect(out).toContain('ORB_T_LOCAL_ON_NON_SHARED_PERSISTENT');
  });
});
