/**
 * Kernel Module - the `kernel/` asks of the running kernel itself (EXEC-METAL-5): reorder the pending worklist, read the
 * worklist, frame and stamp, and apply a granted pure operator by name. Grant: `kernel: { "queue": [reorder], "introspect": [read],
 * "apply:<pattern>": [call], "guest": [spawn] }`.
 *
 * @packageDocumentation
 */

import type { OperatorTypeRef, OsGrantNeed, StdOperatorMeta } from '../types.js';
import { arg, osEffect } from './os-common.js';
import { BOOLEAN, INT, NUMBER, SEXPR, STRING, list, lit, mapOf, nullable, shape, tv, union } from '../signature.js';

type KernelParam = NonNullable<StdOperatorMeta['params']>[number];

function kernelEffect(def: { grant: OsGrantNeed[]; description: string; params: KernelParam[]; example: string; answer?: OperatorTypeRef }): StdOperatorMeta {
  return {
    ...osEffect({ answer: def.answer ?? shape({}), grant: def.grant, description: def.description, params: def.params, example: def.example }),
    module: 'kernel',
    category: 'std-kernel',
    runsOn: 'any',
    host: 'kernel',
  };
}

function kernelPure(def: { description: string; params: KernelParam[]; returnType: OperatorTypeRef; returnSemantics?: StdOperatorMeta['returnSemantics']; grant: OsGrantNeed[]; example: string; minArity?: number }): StdOperatorMeta {
  return {
    module: 'kernel',
    category: 'std-kernel-read',
    evaluation: 'strict',
    minArity: def.minArity ?? def.params.length,
    maxArity: def.params.length,
    description: def.description,
    hasSideEffects: false,
    host: 'kernel',
    grant: def.grant,
    returnType: def.returnType,
    ...(def.returnSemantics ? { returnSemantics: def.returnSemantics } : {}),
    params: def.params,
    example: def.example,
  };
}

const READ: OsGrantNeed[] = [{ kind: 'kernel', access: 'read' }];
const STEP: OsGrantNeed[] = [{ kind: 'kernel', access: 'step' }];

const STEP_FIELDS = { trait: STRING, from: STRING, event: STRING, payload: SEXPR, entity: SEXPR, entityId: STRING, now: NUMBER, entry: BOOLEAN, delivery: shape({ at: NUMBER }), mount: shape({ route: STRING, crumb: STRING }, ['crumb']), emitter: STRING, tick: STRING, facts: BOOLEAN };
const STEP_OPTIONAL = ['from', 'event', 'payload', 'entity', 'entityId', 'now', 'entry', 'delivery', 'mount', 'emitter', 'tick', 'facts'];
const STEP_ANSWER_FIELD = union(lit('fired'), lit('from'), lit('to'), lit('arm'), lit('before'), lit('entity'), lit('emits'), lit('effects'), lit('guards'), lit('failure'), lit('refused'), lit('asks'), lit('delivered'), lit('key'), lit('keyRefused'), lit('keyRequired'), lit('rejected'), lit('deliveryRejected'), lit('quiet'), lit('rendered'), lit('navigations'), lit('queue'), lit('repaints'), lit('owesHost'), lit('entryBefore'), lit('payload'), lit('trait'), lit('event'), lit('emitter'), lit('viewerGuarded'), lit('refusal'));
const STEP_REQUEST = shape({ ...STEP_FIELDS, want: list(STEP_ANSWER_FIELD) }, [...STEP_OPTIONAL, 'want']);
const INDEX_SLOT = shape({ name: STRING, type: STRING, required: BOOLEAN, values: list(STRING), entity: STRING }, ['values', 'entity']);
const INDEX_ROW = shape({ orbital: STRING, trait: STRING, from: STRING, event: STRING, to: STRING, guarded: BOOLEAN, payload: list(INDEX_SLOT) });
const INDEX_ROUTE = shape({ orbital: STRING, trait: STRING, at: INT, trigger: STRING, event: STRING, sourceKind: union(lit('any'), lit('trait'), lit('orbital')), sourceOrbital: STRING, sourceTrait: STRING, keyed: BOOLEAN, guarded: BOOLEAN, mapped: BOOLEAN });
const INDEX_MOUNT = shape({ orbital: STRING, page: STRING, path: STRING, protocol: STRING, listed: list(STRING), embedded: list(STRING), initial: BOOLEAN });
const INDEX_HOST = shape({ trait: STRING, chain: list(STRING) });
const INDEX_OWNER = shape({ orbital: STRING, trait: STRING, stepOwner: STRING, per: nullable(SEXPR), keyed: BOOLEAN });
const INDEX_FIELD = union(lit('orbitals'), lit('initial'), lit('shares'), lit('transitions'), lit('routes'), lit('mounts'), lit('hosts'), lit('owners'), lit('browser'));
const COMMIT_REQUEST = shape({ ...STEP_FIELDS, leg: STRING, run: STRING, session: STRING, request: BOOLEAN, route: STRING }, [...STEP_OPTIONAL, 'leg', 'run', 'session', 'request', 'route']);

const SUBMIT_COMMAND = union(
  shape({ commit: COMMIT_REQUEST }),
  shape({ 'queue-front': STRING }),
  shape({ 'queue-back': STRING }),
  shape({ snapshot: lit(true) }),
  shape({ restore: shape({ snapshot: STRING }) }),
  shape({ 'drop-snapshot': shape({ snapshot: STRING }) }),
  shape({ mount: shape({ route: STRING, session: STRING }, ['session']) }),
  shape({ 'hold-mail': lit(true) }),
);

const STEP_ANSWER = shape({
  fired: BOOLEAN,
  from: STRING,
  to: STRING,
  arm: nullable(INT),
  before: SEXPR,
  entity: SEXPR,
  emits: list(shape({ event: STRING, payload: SEXPR, completion: BOOLEAN, seen: SEXPR })),
  effects: list(SEXPR),
  guards: list(shape({ arm: INT, passed: BOOLEAN })),
  failure: nullable(STRING),
  refused: nullable(lit('io')),
  asks: list(STRING),
  delivered: BOOLEAN,
  key: nullable(STRING),
  keyRefused: nullable(STRING),
  keyRequired: BOOLEAN,
  rejected: nullable(STRING),
  deliveryRejected: SEXPR,
  quiet: BOOLEAN,
  rendered: list(SEXPR),
  navigations: list(shape({ trait: STRING, path: STRING })),
  queue: list(shape({ event: STRING, front: BOOLEAN })),
  repaints: list(shape({ trait: STRING, event: STRING, from: STRING, to: STRING, fired: BOOLEAN, callsite: SEXPR })),
  owesHost: BOOLEAN,
  entryBefore: SEXPR,
  payload: SEXPR,
  trait: STRING,
  event: STRING,
  emitter: nullable(STRING),
  viewerGuarded: BOOLEAN,
}, ['owesHost', 'entryBefore', 'payload', 'trait', 'event', 'emitter', 'viewerGuarded']);

export const KERNEL_OPERATORS: Record<string, StdOperatorMeta> = {
  'kernel/worklist': kernelPure({
    description: 'Snapshot of the pending worklist as it stood at the start of this step: the event, trait and orbital of each item in queue order (grant kernel: { "introspect": [read] }).',
    params: [],
    returnType: list(shape({ event: STRING, trait: STRING, orbital: STRING })),
    grant: READ,
    example: '["kernel/worklist"] // => [{ event, trait, orbital }]',
  }),
  'kernel/frame': kernelPure({
    description: 'The frame of the running step: the trait, its current state, the event being handled and the entity id (grant kernel: { "introspect": [read] }).',
    params: [],
    returnType: shape({ trait: STRING, state: STRING, event: STRING, entityId: STRING }),
    grant: READ,
    example: '["kernel/frame"] // => { trait, state, event, entityId }',
  }),
  'kernel/stamp': kernelPure({
    description: 'The kernel\'s counters now: the clock in milliseconds (now), the dispatch number, the step number inside the dispatch and the journal length (grant kernel: { "introspect": [read] }).',
    params: [],
    returnType: shape({ now: INT, dispatch: INT, step: INT, journal: INT }),
    grant: READ,
    example: '["kernel/stamp"] // => { now, dispatch, step, journal }',
  }),
  'kernel/apply': kernelPure({
    description: 'Apply the pure operator named by name to the list args and answer its result (grant kernel: { "apply:<pattern>": [call] }, the pattern an exact operator name such as "str/concat" or a namespace prefix such as "math/*"). The name must be a static string (a computed name is refused at validate time). Refused: an unknown name, any operator with side effects or a host, kernel/apply itself and every kernel/* operator, and a name the grant does not cover. Arity and type errors are the operator\'s own.',
    params: [arg('name', STRING, 'The operator name; a static string covered by an apply grant'), arg('args', list(tv('T')), 'The operator\'s arguments')],
    returnType: tv('T'),
    returnSemantics: 'applied-operator<0,1>',
    grant: [{ kind: 'kernel', access: 'call', operator: 0 }],
    example: '["kernel/apply", "str/concat", ["a", "b"]] // => "ab"',
  }),
  'kernel/step': kernelPure({
    description: 'Fire one transition of an open guest (the handle program/open answered to this session (another session\'s is refused denied)) and answer it as data (EXEC-METAL-7; grant kernel: { "guest": [step] }). The request names the trait, the state it fires from, the event, and optionally the payload, the entity row the step reads (entity; absent: the trait\'s or keyed row\'s declared defaults and then its stored row, as a step of a trait nothing has touched reads it, never a frame the guest holds), a keyed row (entityId) and the dispatch clock (now, ms; absent: the asking step\'s). Nothing cascades and the guest is left as it was: its trait is restored and its renders dropped after the step. The answer: fired, from, to, arm (null when none fired), before (the row the step started from), entity (the row after the step), emits ({ event, payload, completion, seen } in order; seen is what a host may see of the payload, each field the emit declares as a sealed type answered as { sealed: <type> } (EXEC-IDENTITY-1), for the caller to publish, while payload is what the next step reads; completion marks the reply or failure an effect\'s declared route fired, which a dispatch never collapses, EXEC-QUEUE-4), effects (the step\'s other resolved effects: render-ui, navigate, navigate-back, log; its sets are in entity and its emits in emits), guards ({ arm, passed } of each arm tried), failure (the thrown effect failure, or null), refused and asks, and queue ({ event, front } for each queue-front or queue-back the step ran, in written order: a reorder is a directive for whoever holds the worklist, EXEC-METAL-5, so the kernel stepping the guest applies it to its own queue). A guest with no host (opened with no host ports, as program/open opens one without grants) runs every step in place: its own rows answer its fetches and persists and any other ask fails there, exactly as a native dispatch into it does, and the routed success and failure emits are in emits. On a hosted guest the step is handed to the guest\'s host (GuestHost step), which runs that one step with its I/O answered as it answers a dispatch\'s, under the guest\'s own grants, and nothing it emits is delivered. The answer also carries rendered ({ slot, trait, orbital, embedded, content } for each render-ui the step painted) and navigations ({ trait, path }), as a guest dispatch answer reports them. It also carries repaints ({ trait, event, from, to, fired, callsite } for each call-site child the step\'s render-ui composed that reads @callsitePayload or passes through to one that does: that child\'s lifecycle arm run under the composing payload, callsite, in the order a native dispatch runs them, right after the step and before anything the step queued, EXEC-RENDER-8; a repaint only renders, so its paints are in rendered and it queues nothing). A request with delivery: { at } is a delivery through the trait\'s listen at that position (EXEC-QUEUE-3, EXEC-STEP-1a): its per key is resolved against the raw payload first, then its when guard is checked from the requested state, then its with mapping makes the trigger\'s payload, and the listen\'s trigger fires on the keyed row (key). A keyed delivery that names no row (no entityId) runs nothing and answers keyRequired true with its key, for the caller to step that row (making it on first use and running its INIT first, as a native delivery does); one that names a different row than its key is refused, and on a keyed row also quiet (whether the row is now quiet, EXEC-STEP-1b, as a native dispatch checks it after a blocked delivery). A guard that fails answers delivered false; a key that is not a non-empty string answers delivered false and keyRefused with the reason (a failing guard wins, as a native delivery does); nothing runs either way. A plain request answers delivered true and key null. A request with entry true is a dispatch\'s own event entering the kernel: its payload is checked against the event the trait declares first, and a misfit runs nothing and answers rejected with the refusal a native dispatch answers (EXEC-EVAL-10); a delivery is never an entry. A delivery with mount: { route, crumb? } is a route mount\'s $MOUNT through that listen: its payload is the announcement of that route { page, route, traits, entities, ancestors, label?, crumb? }, built by the guest as a native route mount builds it (EXEC-SEED-7), and a route that resolves to no page delivers nothing. A delivery may name its emitter (the trait whose emit it carries): a per key that is refused (and that the listen\'s when guard, judged from the listener\'s initial state, admits) is then answered to that emitter as a native delivery\'s is: deliveryRejected carries the DELIVERY_REJECTED payload for the emitter\'s declared listeners, or, when it declares none, the step answers rejected with the refusal a native dispatch answers. A step on a keyed row answers quiet: true when it left the row in its trait\'s initial state with its fields the declared defaults and nothing held or deferred for it (EXEC-STEP-1b), for the caller to drop the row once nothing more is queued for it; an unkeyed step answers no quiet. A request naming tick (and no event or delivery) runs that tick of the trait from the state given, its appliesTo, afterEntryMs and guard judged as a tick pass judges them, with no payload; a tick that does not apply answers fired false. A step whose emit breaks its emitter\'s declaration of that emit answers rejected likewise; rejected is null otherwise. `want` (a list of answer field names, such as ["entity", "emits"]) answers only those fields, an unknown name being refused as any refused step is; without it every field is answered. kernel/step is a dry run and never keeps a step: a kernel/submit commit runs the same request and keeps it. A step that cannot run is answered as data, never thrown: delivered false, fired false, and failure the reason (no grant, a handle naming no open guest, a request missing trait, from or event, a trait the guest does not declare, a keyed delivery naming another row than its key, a request naming leg or commit, or the handle "self", which only a kernel/submit commit steps); a step that ran has delivered true or a held-back delivery\'s failure null.',
    params: [
      arg('guest', STRING, 'The guest handle program/open answered'),
      arg('request', STEP_REQUEST, 'The transition to fire: { trait, from, event, payload?, entity?, entityId?, now?, facts? } (facts true: the answer also carries what a client\'s leg planner decides from: owesHost, entryBefore, payload, trait, event, emitter, viewerGuarded, and each effect\'s outcome), or a delivery through one of the trait\'s listens: { trait, from, delivery: { at }, payload } with the raw source payload'),
    ],
    returnType: STEP_ANSWER,
    grant: STEP,
    example: '["kernel/step", "@entity.guest", { "trait": "Src", "from": "idle", "event": "GO", "payload": { "v": 4 } }] // => { fired, from, to, arm, entity, emits, effects, guards, failure, refused, asks }',
  }),
  'kernel/guards': kernelPure({
    description: 'Which arm of a transition would fire, answered as data and run nowhere (EXEC-METAL-7; grant kernel: { "guest": [step] }): the same arguments as kernel/step (the guest one the asking session opened, any other refused), and the arm selection kernel/step makes with no effect run, nothing kept and the guest left as it was. The answer: arm (the arm that would fire, null when none), guards ({ arm, passed } of each guarded arm tried, as kernel/step answers them) and failure (the reason the guards could not be read, or null). A step kernel/step would refuse answers the same failure; a request naming tick, or a guest with a host, is refused, as a tick has no arms and a host runs its guest\'s steps. `want` is kernel/step\'s and is refused here.',
    params: [
      arg('guest', STRING, 'The guest handle program/open answered'),
      arg('request', STEP_REQUEST, 'kernel/step\'s request: { trait, from, event, payload?, entity?, entityId?, now? } or a delivery through one of the trait\'s listens'),
    ],
    returnType: shape({ arm: nullable(INT), guards: list(shape({ arm: INT, passed: BOOLEAN })), failure: nullable(STRING) }),
    grant: STEP,
    example: '["kernel/guards", "@entity.guest", { "trait": "Src", "from": "idle", "event": "GO", "payload": { "v": 4 } }] // => { arm, guards, failure }',
  }),
  'kernel/index': kernelPure({
    description: 'The program tables an open guest\'s loader already holds, answered in one record (EXEC-METAL-7; grant kernel: { "guest": [step] }, the guest the handle program/open answered to this session (another session\'s is refused denied), or "self"): orbitals (trait name to the name of the orbital declaring it), initial (trait name to its initial state name, "" when it declares none) and shares (trait name to { key, intrinsic }, only for a trait whose linkedEntity is a [shared] entity: key is "$shared::<Entity>" and intrinsic the entity\'s @intrinsic field names). transitions (one row per transition arm of every trait, orbital by orbital: { orbital, trait, from, event, to, guarded, payload } with the event\'s payload slots), routes (one per listens entry: { orbital, trait, at, trigger, event, sourceKind, sourceOrbital, sourceTrait, keyed, guarded, mapped }), mounts (one per page: { orbital, page, path, protocol, listed, embedded, initial }: initial is true on the one page a mount naming no page and no route opens, the [initial] route page, else the first route page) and hosts (each embedded trait with its chain of embedding traits, innermost first: { trait, chain }) and owners (one per trait: { orbital, trait, stepOwner, per, keyed }: stepOwner is the trait\'s declared stepOwner knob, "" when it declares none; per is its first listens `per` key expression, null when none; keyed is true when any listens entry has one) and browser (the sorted trait names this kernel does not step itself because they are left to the other half: on a host the [client] traits a route page places, on a browser kernel the non-[client] traits; empty when the kernel runs client traits) are answered only when asked for. The options\' want (a list of orbitals, initial, shares, transitions, routes, mounts, hosts, owners, browser) answers only those fields, an unknown name being refused; without it orbitals, initial and shares are answered. A pure read: nothing is stepped and the guest is left as it was.',
    params: [
      arg('guest', STRING, 'The guest handle program/open answered, or "self"'),
      arg('options', shape({ want: list(INDEX_FIELD) }, ['want']), 'Optional: { want } projecting the answer\'s fields', true),
    ],
    returnType: shape({ orbitals: mapOf(STRING, STRING), initial: mapOf(STRING, STRING), shares: mapOf(STRING, shape({ key: STRING, intrinsic: list(STRING) })), transitions: list(INDEX_ROW), routes: list(INDEX_ROUTE), mounts: list(INDEX_MOUNT), hosts: list(INDEX_HOST), owners: list(INDEX_OWNER), browser: list(STRING) }, ['orbitals', 'initial', 'shares', 'transitions', 'routes', 'mounts', 'hosts', 'owners', 'browser']),
    grant: STEP,
    minArity: 1,
    example: '["kernel/index", "@entity.guest", { "want": ["initial"] }] // => { initial }',
  }),
  'kernel/submit': kernelEffect({
    grant: [{ kind: 'kernel', access: 'step', commands: 1 }],
    answer: shape({ answers: list(SEXPR), failed: nullable(INT) }),
    description: 'Run a list of kernel commands in order as one ask, one completion and one journal entry (grant kernel: { "guest": [step], "queue": [reorder] }). commands is a list of records each with exactly one key: commit { the commit request } steps the guest and keeps it, as a kernel/submit commit does; queue-front and queue-back with an event name reorder the worklist, as queue-front and queue-back do. snapshot {} seals a deep copy of the named guest\'s in-memory rows and of every trait instance\'s state and frame and answers { snapshot: <handle> }; restore { snapshot } puts the guest back exactly as that handle sealed it, so a later kernel/step reads the restored rows and frames (the handle stays valid); drop-snapshot { snapshot } frees it; mount { route, session } records route\'s page as the guest\'s session page (the guest\'s program session when session is absent) with no deliveries, needs step and refuses "self", and answers {}. hold-mail true makes the guest (or "self") hold the mail proc/submit posts to its processes for its .lolo kernel to take, as a guest opened kernel: "lolo" does; it needs step and answers {}. Handles live in a table the guest owns, end with the guest, count in the bytes it holds (EXEC-COST-2), and are refused after a drop or on another guest. A commit or mount naming a `session` other than the asking step\'s own needs the grant proc: { "mailbox": [post] } on the calling orbital, else it fails denied. A guest whose rows live in its host\'s store refuses snapshot as invalid. snapshot, restore and drop-snapshot need step, and answer { snapshot } or {}. The guest is the handle program/open answered to this session (another session\'s is refused denied), or "self"; a list of queue commands alone ignores it. The grant is derived from a literal list: a commit, snapshot, restore and drop-snapshot need step, a queue command needs reorder; a list that is not literal is checked at run time. Success payload: { answers, failed }: answers holds one answer per command in list order (a commit\'s is { step }, a queue command\'s is {}); a failing command stops the list, its answer is { failure } and each later command is answered "skipped"; failed is the index of the failing command, null when none failed. A queue command that follows a commit in a call whose answer arrives after the step ended reorders nothing and is refused.',
    params: [
      arg('guest', STRING, 'The guest handle program/open answered, or "self"'),
      arg('commands', list(SUBMIT_COMMAND), 'The commands, each a record with exactly one of commit, snapshot, restore, drop-snapshot, mount, queue-front, queue-back'),
    ],
    example: '["kernel/submit", "@entity.guest", [{ "commit": { "trait": "Src", "from": "idle", "event": "GO" } }, { "queue-front": "URGENT" }], { "emit": { "success": "SUBMITTED", "failure": "SUBMIT_REFUSED" } }]',
  }),
};
