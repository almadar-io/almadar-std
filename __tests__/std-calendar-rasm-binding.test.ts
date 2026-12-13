// G-STD-619: Rasm views bind the consumer's own entity (std-calendar, std-chat-workspace), so they must not be [client]-local.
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

describe('std-calendar Rasm view on a persistent entity', { timeout: 120_000 }, () => {
  it('binds a rebound model and Rasm view to a persistent, non-shared event entity and validates clean', () => {
    const { status, out } = validate('calendar-rasm-persistent.lolo');
    expect(out).not.toContain('ORB_T_LOCAL_ON_NON_SHARED_PERSISTENT');
    expect(status).toBe(0);
  });

  it('binds std-chat-workspace Rasm panels to a persistent, non-shared channel entity and validates clean', () => {
    const { status, out } = validate('chat-rasm-persistent.lolo');
    expect(out).not.toContain('ORB_T_LOCAL_ON_NON_SHARED_PERSISTENT');
    expect(status).toBe(0);
  });

  it('control: a [client] trait on a persistent, non-shared entity is still refused', () => {
    const { status, out } = validate('browse-rasm-persistent-client.lolo');
    expect(status).not.toBe(0);
    expect(out).toContain('ORB_T_LOCAL_ON_NON_SHARED_PERSISTENT');
  });
});
