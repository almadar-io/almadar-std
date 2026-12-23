/**
 * Sched Module - the `sched/` floor family (EXEC-METAL-8): typed pure reads of the scheduler the kernel runs on, and `sched/submit`,
 * the typed command list that acts on its run queues. Grant: `sched: { "introspect": [read], "queue": [push, take, run, steal, park, unpark] }`.
 *
 * @packageDocumentation
 */

import type { OperatorTypeRef, OsGrantNeed, StdOperatorMeta } from '../types.js';
import { arg, osEffect } from './os-common.js';
import { BOOLEAN, INT, SEXPR, STRING, list, nullable, shape, union } from '../signature.js';

type SchedParam = NonNullable<StdOperatorMeta['params']>[number];

function schedPure(def: { description: string; returnType: OperatorTypeRef; example: string; params?: SchedParam[] }): StdOperatorMeta {
  const params = def.params ?? [];
  return {
    module: 'sched',
    category: 'std-sched-read',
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

const READ: OsGrantNeed[] = [{ kind: 'sched', access: 'read' }];

const SLOT = shape({ slot: INT, queued: INT, sleeping: BOOLEAN });
const ENTRY = shape({ process: STRING, rank: INT, arrival: INT });
const QUEUE = shape({ queue: STRING, entries: list(ENTRY) });
const RECORDED = shape(
  { process: STRING, message: STRING, trait: STRING, event: STRING, tick: STRING, key: STRING, route: STRING, units: INT, parked: BOOLEAN },
  ['trait', 'event', 'tick', 'key', 'route', 'units', 'parked'],
);
const UNITS = shape({ perTurn: INT, left: nullable(INT) });

const SCHED_READS: Record<string, StdOperatorMeta> = {
  'sched/slots': schedPure({
    description: 'The scheduler slots of the process (the options\' guest, the handle program/open answered to this session (another session\'s is refused denied) or "self", names the kernel asked; grant sched: { "introspect": [read] }): slot (index), queued (entries on its run queue) and sleeping (its thread waits for work). Empty before a mailbox first had mail on scheduler threads.',
    params: [arg('options', shape({ guest: STRING }, ['guest']), 'Optional: { guest? }', true)],
    returnType: list(SLOT),
    example: '["sched/slots"] // => [{ slot: 0, queued: 0, sleeping: true }]',
  }),
  'sched/queues': schedPure({
    description: 'The run queues the asking kernel can see (the options\' guest, the handle program/open answered to this session (another session\'s is refused denied) or "self", answers that guest\'s own queues; grant sched: { "introspect": [read] }): "here" (the calling-thread scheduler of a kernel no host drives) and "slot:<n>" for each scheduler slot, each with its entries in the order the one pick rule takes them (lowest rank, then earliest arrival, EXEC-CONC-2): process (the process the runnable runs, "" when it names none), rank (0 for a call or a resume, 1 otherwise) and arrival (the process-wide arrival number).',
    params: [arg('options', shape({ guest: STRING }, ['guest']), 'Optional: { guest? }', true)],
    returnType: list(QUEUE),
    example: '["sched/queues"] // => [{ queue: "here", entries: [{ process: "Line#r1", rank: 1, arrival: 7 }] }]',
  }),
  'sched/recorded': schedPure({
    description: 'The schedule the kernel followed, as data (grant sched: { "introspect": [read] }): each message a process started, in the order the turns ended, as { process, message, trait?, event?, tick?, key?, route?, units?, parked? } (the recordedEntry of twin.schema.json). Empty while the kernel follows no schedule. The native side takes the same records as its schedule input (Schedule::allow_recorded).',
    returnType: list(RECORDED),
    example: '["sched/recorded"] // => [{ process: "Line#r1", message: "deliver", trait: "Line", event: "WORK", units: 1, parked: false }]',
  }),
  'sched/units': schedPure({
    description: 'The unit counter of the running turn (the options\' guest, one this session opened, names the kernel asked; grant sched: { "introspect": [read] }): perTurn (UNITS_PER_TURN, EXEC-CONC-9) and left (units the turn may still run before its cascade yields; null when no turn is armed).',
    params: [arg('options', shape({ guest: STRING }, ['guest']), 'Optional: { guest? }', true)],
    returnType: UNITS,
    example: '["sched/units"] // => { perTurn: 64, left: 63 }',
  }),
};

const SUBMIT_COMMAND = union(
  shape({ push: shape({ id: STRING, guest: STRING }, ['guest']) }),
  shape({ take: shape({ queue: STRING, process: STRING, guest: STRING }, ['guest']) }),
  shape({ run: shape({ process: STRING, guest: STRING }, ['guest']) }),
  shape({ steal: shape({ from: STRING, to: STRING, process: STRING, guest: STRING }, ['guest']) }),
  shape({ park: shape({ process: STRING, guest: STRING }, ['guest']) }),
  shape({ unpark: shape({ process: STRING, guest: STRING }, ['guest']) }),
);

const SCHED_EFFECTS: Record<string, StdOperatorMeta> = {
  'sched/submit': {
    ...osEffect({
      grant: [{ kind: 'sched', access: 'push', commands: 0 }],
      answer: shape({ answers: list(SEXPR), failed: nullable(INT) }),
      description: 'Run a list of scheduler commands in order as one ask, one completion and one journal entry (grant sched: { "queue": [push, take, run, steal, park, unpark] }; EXEC-METAL-8). commands is a list of records each with exactly one key, and each may name a guest (the handle program/open answered to this session (another session\'s is refused denied), or "self"). push { id } puts the process\'s mailbox on a run queue when it holds mail and is on none (a mailbox held by a parked turn stays idle until released) and answers { pushed } (false when it was already queued or holds no mail). take { queue: \"here\" | \"slot:<n>\", process } removes the process\'s runnable from that queue without running it and answers { process, rank, arrival } (not-found when the queue holds none of it); run { process } runs one turn of a runnable that was taken, under the turn\'s unit budget (EXEC-CONC-9), and answers { process, more } (more: it holds more mail and went back on the here queue); steal { from, to, process } moves the runnable between two queues, keeping its rank and arrival, and answers { process, rank, arrival }; park { process } and unpark { process } are proc/submit hold and release on that process (one hold counter): a parked process runs none of its mail until unparked. Taking the pick rule\'s choice is the program\'s: read sched/queues, which lists each queue in pick order, and take the first. A grant is derived from a literal list: every command needs queue; a list that is not literal is checked at run time. Success payload: { answers, failed }: answers holds one answer per command in list order; a failing command stops the list, its answer is { failure } and each later command is answered "skipped"; failed is the index of the failing command, null when none failed.',
      params: [arg('commands', list(SUBMIT_COMMAND), 'The commands, each a record with exactly one of push, take, run, steal, park, unpark')],
      example: '["sched/submit", [{ "push": { "id": "Line#r1" } }], { "emit": { "success": "SUBMITTED", "failure": "SUBMIT_REFUSED" } }]',
    }),
    module: 'sched',
    category: 'std-kernel',
    runsOn: 'any',
    host: 'kernel',
  },
};

export const SCHED_OPERATORS: Record<string, StdOperatorMeta> = { ...SCHED_READS, ...SCHED_EFFECTS };
