/**
 * Clock Module - the `clock/` floor family (EXEC-METAL-9): typed pure reads of the kernel's armed clock (the next instant it asks
 * its host to wake it, and every row it will fire), and `clock/submit`, the typed command list that arms, cancels and takes (answers and advances the due ticks) deadlines on it.
 * Grant: `clock: { "introspect": [read], "deadline": [arm, cancel, take] }`.
 *
 * @packageDocumentation
 */

import type { OperatorTypeRef, OsGrantNeed, StdOperatorMeta } from '../types.js';
import { arg, osEffect } from './os-common.js';
import { INT, NUMBER, SEXPR, STRING, list, nullable, shape, union } from '../signature.js';

type ClockParam = NonNullable<StdOperatorMeta['params']>[number];

function clockPure(def: { description: string; returnType: OperatorTypeRef; example: string; params?: ClockParam[] }): StdOperatorMeta {
  const params = def.params ?? [];
  return {
    module: 'clock',
    category: 'std-clock-read',
    evaluation: 'strict',
    minArity: 0,
    maxArity: params.length,
    description: def.description,
    hasSideEffects: false,
    host: 'kernel',
    grant: READ,
    returnType: def.returnType,
    params,
    example: def.example,
  };
}

const READ: OsGrantNeed[] = [{ kind: 'clock', access: 'read' }];

const NEXT = shape({ at: nullable(INT), key: nullable(STRING) });
const ROW = shape({ key: STRING, at: INT, trait: STRING, kind: STRING, tick: STRING, rows: list(STRING), session: STRING }, ['session']);

const CLOCK_READS: Record<string, StdOperatorMeta> = {
  'clock/next': clockPure({
    description: 'The next instant the kernel will ask its host to wake it (the options\' guest, the handle program/open answered to this session (another session\'s is refused denied) or "self", names the kernel asked; grant clock: { "introspect": [read] }): at (epoch milliseconds) and key (the row\'s key), both null while nothing is armed or due. It is the first row of clock/table.',
    params: [arg('options', shape({ guest: STRING }, ['guest']), 'Optional: { guest? }', true)],
    returnType: NEXT,
    example: '["clock/next"] // => { at: 1767225600000, key: "Beat.tick" }',
  }),
  'clock/table': clockPure({
    description: 'Every row the kernel\'s one clock will fire, sorted by instant (the options\' guest, one this session opened, names the kernel asked; grant clock: { "introspect": [read] }): key (the row\'s key), at (epoch milliseconds), trait, tick (the event it fires), rows (the row ids it fires on, empty for an unkeyed trait), session (when a session owns the row) and kind: "interval" or "cron" for a declared tick, "tick" for an armed row of a declared deadline tick (EXEC-TICK-9), "deadline" for an event armed by clock/submit.',
    params: [arg('options', shape({ guest: STRING }, ['guest']), 'Optional: { guest? }', true)],
    returnType: list(ROW),
    example: '["clock/table"] // => [{ key: "Beat.tick", at: 1767225600000, trait: "Beat", kind: "interval" }]',
  }),
};

const SUBMIT_COMMAND = union(
  shape({ arm: shape({ key: STRING, at: NUMBER, trait: STRING, event: STRING, guest: STRING }, ['guest']) }),
  shape({ cancel: shape({ key: STRING, guest: STRING }, ['guest']) }),
  shape({ take: shape({ now: NUMBER, guest: STRING, session: STRING }, ['guest', 'session']) }),
);

const CLOCK_EFFECTS: Record<string, StdOperatorMeta> = {
  'clock/submit': {
    ...osEffect({
      grant: [{ kind: 'clock', access: 'arm', commands: 0 }],
      answer: shape({ answers: list(SEXPR), failed: nullable(INT) }),
      description: 'Run a list of clock commands in order as one ask, one completion and one journal entry (grant clock: { "deadline": [arm, cancel, take] }; EXEC-METAL-9). commands is a list of records each with exactly one key, and each may name a guest (the handle program/open answered to this session (another session\'s is refused denied), or "self"). arm { key, at, trait, event } puts one row on the kernel\'s one deadline table (EXEC-TICK-9: no second timer): at the epoch millisecond `at`, the kernel delivers `event` to `trait` as an ordinary dispatch in the session that armed it, once; the host still wakes only at the instant the kernel names (clock/next). A key belongs to the session that armed it (program-session steps share one): arm moves and cancel removes only that session\'s row, so a key armed again by its owner moves its row. A take naming a `session` other than the asking step\'s own needs the grant proc: { "mailbox": [post] }, else denied. It answers { armed, replaced }. cancel { key } takes the key\'s row off the table and answers { cancelled }; a key that is not armed is not-found. take { now, session? } answers { ticks: [{ trait, tick, rows, session? }] }: the ticks due at `now` on that kernel\'s one tick clock and deadline table, taken off it (interval phases advance, deadline rows leave the table), exactly what a tick pass would run. A grant is derived from a literal list: every command needs deadline; a list that is not literal is checked at run time. Success payload: { answers, failed }: answers holds one answer per command in list order; a failing command stops the list, its answer is { failure } and each later command is answered "skipped"; failed is the index of the failing command, null when none failed.',
      params: [arg('commands', list(SUBMIT_COMMAND), 'The commands, each a record with exactly one of arm, cancel, take')],
      example: '["clock/submit", [{ "arm": { "key": "nudge", "at": 1767225600000, "trait": "Line", "event": "WORK" } }], { "emit": { "success": "SUBMITTED", "failure": "SUBMIT_REFUSED" } }]',
    }),
    module: 'clock',
    category: 'std-kernel',
    runsOn: 'any',
    host: 'kernel',
  },
};

export const CLOCK_OPERATORS: Record<string, StdOperatorMeta> = { ...CLOCK_READS, ...CLOCK_EFFECTS };
