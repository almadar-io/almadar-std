/**
 * Proc Module - the `proc/` floor family (EXEC-METAL-8): typed pure reads of the processes the kernel holds, and `proc/submit`, the
 * typed command list that creates, drops, posts to, takes from, holds, releases and monitors them. Grant:
 * `proc: { "introspect": [read], "lifecycle": [create, drop], "mailbox": [post, take, hold, release, monitor] }`.
 *
 * @packageDocumentation
 */

import type { OperatorTypeRef, OsGrantNeed, StdOperatorMeta } from '../types.js';
import { arg, osEffect } from './os-common.js';
import { BOOLEAN, INT, SEXPR, STRING, list, lit, nullable, shape, union } from '../signature.js';

type ProcParam = NonNullable<StdOperatorMeta['params']>[number];

function procPure(def: { description: string; params: ProcParam[]; returnType: OperatorTypeRef; example: string; minArity?: number }): StdOperatorMeta {
  return {
    module: 'proc',
    category: 'std-proc-read',
    evaluation: 'strict',
    minArity: def.minArity ?? def.params.length,
    maxArity: def.params.length,
    description: def.description,
    hasSideEffects: false,
    host: 'kernel',
    grant: READ,
    returnType: def.returnType,
    params: def.params,
    example: def.example,
  };
}

const READ: OsGrantNeed[] = [{ kind: 'proc', access: 'read' }];

const PROC_KIND = union(lit('program'), lit('session'), lit('row'), lit('store-call'));
const PROCESS = shape({ id: STRING, kind: PROC_KIND, mailbox: INT, held: BOOLEAN, asking: BOOLEAN, arrival: INT, rank: INT });

const PROC_READS: Record<string, StdOperatorMeta> = {
  'proc/self': procPure({
    description: 'The process the running step belongs to (grant proc: { "introspect": [read] }): id (program, session:<id>, <trait>#<row> or store-call:<key>), kind, mailbox (messages waiting), held (a turn of it is parked on a call), asking (a turn of it waits on a host ask), arrival (when its mailbox last went from empty to holding mail, the order the pick rule breaks rank ties by; 0 with no mail) and rank (its mailbox\'s pick rank: 0 while it holds a call or a resume, 1 otherwise).',
    params: [],
    returnType: PROCESS,
    example: '["proc/self"] // => { id, kind, mailbox, held, asking, arrival, rank }',
  }),
  'proc/table': procPure({
    description: 'Every process the asking kernel holds, sorted by id, each as proc/self answers it (grant proc: { "introspect": [read] }). The options\' guest (the handle program/open answered to this session (another session\'s is refused denied), or "self") answers that guest\'s own table, which never lists the opener\'s processes (EXEC-CONC-7); kinds keeps only the named kinds.',
    params: [
      arg('options', shape({ guest: STRING, kinds: list(PROC_KIND) }, ['guest', 'kinds']), 'Optional: { guest?, kinds? }', true),
    ],
    returnType: list(PROCESS),
    minArity: 0,
    example: '["proc/table", { "kinds": ["row"] }] // => [{ id, kind, mailbox, held, asking, arrival, rank }]',
  }),
};

const CREATE_KIND = union(lit('row'), lit('session'), lit('store-call'));
const SUBMIT_COMMAND = union(
  shape({ create: shape({ kind: CREATE_KIND, key: STRING, guest: STRING }, ['guest']) }),
  shape({ drop: shape({ id: STRING, guest: STRING }, ['guest']) }),
  shape({ post: shape({ id: STRING, trait: STRING, message: shape({ event: STRING, payload: SEXPR }, ['payload']), guest: STRING }, ['trait', 'guest']) }),
  shape({ take: shape({ id: STRING, kind: union(lit('call'), lit('resume')), except: list(STRING), guest: STRING }, ['kind', 'except', 'guest']) }),
  shape({ hold: shape({ id: STRING, guest: STRING }, ['guest']) }),
  shape({ release: shape({ id: STRING, guest: STRING }, ['guest']) }),
  shape({ monitor: shape({ id: STRING, guest: STRING }, ['guest']) }),
);

const PROC_EFFECTS: Record<string, StdOperatorMeta> = {
  'proc/submit': {
    ...osEffect({
      grant: [{ kind: 'proc', access: 'post', commands: 0 }],
      answer: shape({ answers: list(SEXPR), failed: nullable(INT) }),
      description: 'Run a list of process commands in order as one ask, one completion and one journal entry (grant proc: { "lifecycle": [create, drop], "mailbox": [post, take, hold, release, monitor] }; EXEC-METAL-8). commands is a list of records each with exactly one key, and each may name a guest (the handle program/open answered to this session (another session\'s is refused denied), or "self"; absent: the asking kernel, and a guest\'s own processes never reach the opener\'s, EXEC-CONC-7). create { kind: "row" | "session" | "store-call", key } makes the process record the kernel makes when that process first runs, answers { id } and refuses a kind it cannot make; drop { id } removes a process the kernel holds, as the end of a session or the deletion of a row does; post { id, trait?, message: { event, payload? } } puts the message last in that process\'s mailbox (a row\'s id names its trait; the program and a session take trait, the program-wide or per-session trait the event is for) (FIFO per sender and receiver, refused as mailbox-full when the mailbox holds its bound, EXEC-CONC-11); take { id, kind?, except? } answers the first message of the process\'s mail that the asker may receive (kind "call" or "resume" names the kernel\'s own rank-0 messages and is refused; except is a list of event labels to skip: the first message whose event is not listed is taken and the skipped ones stay in place and in order, null when every message is listed) as { from, event, payload }, or null when there is none; hold { id } and release { id } take and give back one hold on the process, as a turn parked on a call does (a release with no hold of the list\'s kind is invalid); monitor { id } registers the asking process to be told when that process ends or crashes. A grant is derived from a literal list: create and drop need lifecycle, every other command needs mailbox; a list that is not literal is checked at run time. Success payload: { answers, failed }: answers holds one answer per command in list order; a failing command stops the list, its answer is { failure } and each later command is answered "skipped"; failed is the index of the failing command, null when none failed.',
      params: [arg('commands', list(SUBMIT_COMMAND), 'The commands, each a record with exactly one of create, drop, post, take, hold, release, monitor')],
      example: '["proc/submit", [{ "post": { "id": "Line#r1", "message": { "event": "WORK" } } }], { "emit": { "success": "SUBMITTED", "failure": "SUBMIT_REFUSED" } }]',
    }),
    module: 'proc',
    category: 'std-kernel',
    runsOn: 'any',
    host: 'kernel',
  },
};

export const PROC_OPERATORS: Record<string, StdOperatorMeta> = { ...PROC_READS, ...PROC_EFFECTS };
