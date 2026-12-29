/**
 * Program Module — read, print and evaluate programs held as data.
 *
 * A program is a quoted S-expression (`quote` / `quasiquote`). `program/read`
 * parses `.lolo` text into one, `program/print` formats one back to `.lolo`, and
 * `program/validate` reports whether one passes the same 0-error / 0-warning gate as
 * `orb validate` without writing, `program/eval` validates one and writes it into the workspace, returning its traits as
 * values or the validator's errors as data.
 * `program/compose` assembles several
 * programs into one app (core `composeAppFromFiles`: pages, layout, wiring, nav).
 * A program is `.orb` IR; an orbital value at `orbitals[i]` stands for its import
 * orbital. Options are positional; the `{ emit: { success, failure } }` config is
 * always its own trailing argument. All of them run on the server. Design:
 * `docs/Almadar_Studio_Behavior.md`.
 *
 * @packageDocumentation
 */

import type { StdOperatorMeta } from '../types.js';
import { BOOLEAN, EMIT_ENVELOPE, EVENT_KEY, NUMBER, SEXPR, STRING, list, lit, mapOf, nullable, openShape, shape, union } from '../signature.js';

const EMIT_OPTIONS: NonNullable<StdOperatorMeta['params']>[number] = { name: 'options', type: EMIT_ENVELOPE, description: 'Emit configuration ({ emit: { success, failure } })', optional: true };

const GUEST_GRANTS = shape({ fs: list(shape({ glob: STRING, modes: list(STRING) })), exec: list(STRING), net: list(shape({ target: STRING, kinds: list(STRING) })), env: list(STRING), stdio: list(STRING), sys: list(STRING), desktop: list(STRING), dev: list(shape({ target: STRING, kinds: list(STRING) })), mem: list(shape({ target: STRING, kinds: list(STRING) })), kernel: list(shape({ target: STRING, kinds: list(STRING) })), credentials: list(STRING), kv: mapOf(STRING, list(STRING)) }, ['fs', 'exec', 'net', 'env', 'stdio', 'sys', 'desktop', 'dev', 'mem', 'kernel', 'credentials', 'kv']);

const GUEST_HOST_ASK = shape({ trait: STRING, op: STRING, ask: STRING });

const VALIDATION_FINDING = openShape({ code: STRING, path: STRING, message: STRING });
const ValidationReport = shape({
  success: BOOLEAN,
  valid: BOOLEAN,
  errors: nullable(list(VALIDATION_FINDING)),
  warnings: nullable(list(VALIDATION_FINDING)),
  stats: nullable(openShape({ orbitals: NUMBER, entities: NUMBER, traits: NUMBER, pages: NUMBER })),
});

const PROVE_PROPOSITION = shape({ kind: STRING, entity: STRING, trait: STRING, state: STRING, from: STRING, event: STRING, to: STRING, expr: SEXPR }, ['entity', 'trait', 'state', 'from', 'event', 'to']);
const PROVE_FINDING = shape({ verdict: union(lit('violated'), lit('unproved')), reason: STRING, counterexample: mapOf(STRING, SEXPR), site: STRING, proposition: PROVE_PROPOSITION }, ['counterexample']);

const EVAL_STEP = shape({ kind: union(lit('enter'), lit('exit'), lit('iter'), lit('skip')), path: list(union(NUMBER, STRING)), value: SEXPR, error: STRING }, ['value', 'error']);
// `nested` holds played effects of this same shape; operator types cannot recurse, so its items are SEXPR.
const STEP_COST = shape({ startNs: NUMBER, ns: NUMBER, allocs: NUMBER, allocBytes: NUMBER });
const GUEST_OUTCOME = shape({ trait: STRING, event: nullable(STRING), from: STRING, to: STRING, fired: BOOLEAN, owner: STRING, crossing: BOOLEAN, ownerId: STRING, session: STRING, cost: STEP_COST }, ['cost', 'ownerId', 'session']);
const PLAYED_EFFECT = shape({ type: STRING, args: list(SEXPR), status: union(lit('executed'), lit('failed'), lit('skipped')), error: STRING, code: union(lit('not-found'), lit('no-row-key'), lit('duplicate-id'), lit('denied'), lit('derived-failed'), lit('undeclared-entity')), routed: BOOLEAN, nested: list(SEXPR), cost: STEP_COST }, ['error', 'code', 'nested', 'cost']);
const PLAYED_EMIT = shape({ type: STRING, payload: mapOf(STRING, SEXPR), timestamp: NUMBER }, ['payload']);
const PLAYED_GUARD = shape({ arm: NUMBER, guard: SEXPR, passed: BOOLEAN, trace: list(EVAL_STEP), error: STRING }, ['error']);
const PROPOSITION_BINDINGS = shape({ entity: SEXPR, fromEntity: SEXPR, payload: SEXPR });
const PLAYED_ENSURES = shape({ proposition: SEXPR, verdict: union(lit('held'), lit('broken'), lit('inconclusive')), reason: STRING, counterexample: PROPOSITION_BINDINGS }, ['reason', 'counterexample']);
const PENDING_ASK = shape({ trait: STRING, operator: STRING, args: list(SEXPR), key: STRING });
const PLAYED_OUTCOME = shape({ orbital: STRING, trait: STRING, event: STRING, from: STRING, to: STRING, arm: NUMBER, fired: BOOLEAN, effects: list(PLAYED_EFFECT), emitted: list(PLAYED_EMIT), cost: STEP_COST }, ['arm', 'cost']);
const PLAYED_STEP = openShape({
  orbital: STRING, trait: STRING, from: STRING, event: STRING, payload: mapOf(STRING, SEXPR),
  result: openShape({ trait: STRING, event: STRING, transitionFired: BOOLEAN, effects: list(PLAYED_EFFECT), emitted: list(PLAYED_EMIT), guards: list(PLAYED_GUARD), ensures: list(PLAYED_ENSURES), pendingAsks: list(PENDING_ASK), outcomes: list(PLAYED_OUTCOME) }),
});
const STEP_EMIT = shape({ event: STRING, payload: nullable(mapOf(STRING, SEXPR)) });
const STEP_GUARD = shape({ arm: NUMBER, guard: SEXPR, passed: BOOLEAN, error: STRING }, ['error']);
const STEP_OUTCOME = shape({
  trait: STRING, executed: BOOLEAN, previousState: STRING, newState: STRING, emits: list(STEP_EMIT), firedArm: nullable(NUMBER),
  guards: list(STEP_GUARD), effects: list(PLAYED_EFFECT), failure: nullable(STRING), orbital: STRING, event: STRING, ensures: list(PLAYED_ENSURES), cost: STEP_COST,
}, ['cost']);
const RAW_STEP_REPORT = shape({
  success: BOOLEAN,
  steps: list(openShape({ outcomes: list(STEP_OUTCOME), states: mapOf(STRING, STRING), pendingAsks: list(PENDING_ASK) })),
  dispatchModes: mapOf(STRING, STRING),
  error: STRING, trait: STRING, outcomes: list(STEP_OUTCOME),
}, ['steps', 'dispatchModes', 'error', 'trait', 'outcomes']);

const OS_GRANT_FINDING = shape({
  code: union(lit('missing'), lit('unused'), lit('entry-invalid'), lit('target-not-static')),
  orbital: STRING, call: STRING, entry: STRING, site: STRING, grant: STRING, app: BOOLEAN, argument: NUMBER,
  via: union(lit('config'), lit('config-unresolvable'), lit('computed-path')),
  bounded: BOOLEAN,
}, ['orbital', 'call', 'entry', 'grant', 'app', 'argument', 'via', 'bounded']);

const GENERATE_OPTIONS = openShape({
  path: STRING,
  output: STRING,
  shell: STRING,
  mode: STRING,
  frontend: STRING,
  backend: STRING,
  backendUrl: STRING,
  renderer: STRING,
  patterns: STRING,
  devLogs: BOOLEAN,
  host: STRING,
  listenHost: STRING,
  port: NUMBER,
  emitOrb: STRING,
  webClient: BOOLEAN,
  source: STRING,
});

export const PROGRAM_OPERATORS: Record<string, StdOperatorMeta> = {
  'program/read': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Parse `.lolo` source text into a quoted program. With inspect:true and an absolute path, return the resolved program, original-source anchors and imported source provenance; version identifies the editor document; with anchors:true as well, only `{ program, sourceMap, lazy }` and the encodings, without the imports, definitions, composition or the models built from the program. With embeds:true, the text\'s inline behavior embeds `[{ orbital, trait, behavior, line, column }]` (what `orb embeds` prints). With resolve:true and the absolute path, the file resolved as `orb resolve` prints it, `{ program, text, loadedResolved, programPath? }` (`loadedResolved` is true when the file already carried the `resolved` stamp and was loaded as it is, false when it was authored: a `.lolo` or an unresolved `.orb`; `programPath` is where the resolved program lives: the source when it was already resolved, `output` when it was resolved and written, absent when it was resolved in memory only). An already resolved source is answered as it was read and never written out again, even with output, and never refused for locales or lazy behaviors: its catalogs and lazy behaviors sit beside it from resolve time (EXEC-LOAD-1). With `text: false` and no output, `{ program, lazy: [{ orbital, program }] }` is answered and nothing is written (a program with lazy behaviors or locales is not refused); with `text: false` and output, the same read as above is answered without `text`, so the program text is never held in the answer. With `text: false`, no output and `owners: true`, the answer also carries `owners`, the root program\'s owners fact in the shape `program/inputs { owners: true }` answers (`{ traits: [{ trait, owner }], edges: [{ event, from?, to, triggers, keyed, crossing }] }`, EXEC-CONC-10), read from a kernel the program is only registered in: no `INIT`, `$MOUNT`, tick or seed runs and nothing is asked of a host; `owners` with text or output is refused. With `text: false`, no output and `placements: true`, the answer also carries `placements`: where the kernel runs each call of the program and its lazy programs that the operator table puts on the server but the kernel places elsewhere, keyed by the call\'s key; `placements` with text or output is refused. With `text: false`, no output and `loadCheck: true`, the answer also carries `loadCheck`: the kernel\'s check at load of the root program and each lazy program, `[{ program, findings: [{ code, path, message }] }]`, run on the resolved programs without registering them; `loadCheck` with text or output is refused. With `text: false`, no output and `origin: true`, the answer also carries `origin`, the root program\'s client origin table `{ entries: [{ trait, event, origin }] }`: every (trait, event) a client may send and why (a step the browser runs or a declared external input, G-CROSS-959), sorted by trait and event, read from a kernel the program is only registered in, the same table the kernel\'s gate reads; `origin` with text or output is refused. With `text: false`, no output and `hosts: true`, the answer also carries `hosts`, the root program\'s hosts fact `{ declared, targets, unanswered: [{ op, hosts }], unpainted: [{ pattern, hosts }] }` (G-CROSS-805): `declared` is true when the header names `hosts: [...]`, `targets` the hosts it targets (every host when it names none), `unanswered` each host ask the program calls that a target host\'s shell does not answer, `unpainted` each pattern it paints that a target\'s renderer does not, read from the shells\' generated tables; `hosts` with text or output is refused. With `text: false`, no output and `guests: true`, the answer also carries `guests`, `[{ spec, grants, missing }]`: each behavior the program names as a literal `(behavior/ref "<spec>")` (a guest it may open, as the compiler resolved the spec, in order of first appearance), the `env`, `net` and `fs` the guest\'s program declares (`grants`, the app header and every orbital\'s own), and `missing`, the entries of those that the opening program\'s own grants do not cover (the check `program/open` makes when it opens the guest as declared; empty when covered); `guests` with text or output is refused. With `text: false`, no output and `guestPaths: [path]` (absolute paths of programs, a `.lolo` or a resolved `.orb` such as an app\'s current release), `guests` also carries one row per path, in order, with the path as `spec`, checked the same way against the opening program\'s grants and `found: false` (nothing declared or missing) when no file is at the path, so a host whose grants change can name the programs it would refuse before it runs (G-CROSS-1096); a file there that does not read fails the call, naming it; every row carries `found` (true for a named behavior); `guestPaths` with text or output is refused. With `text: false`, no output and `clientDropped: true`, the answer also carries `clientDropped`, `[{ page, orbital, trait }]`: each trait a page of the resolved program lists that the client program (`runs_on::client_program`) drops with its orbital, so the client build would fail with `InvalidReference` (empty when none); `clientDropped` with text or output is refused. With findings:true, the `.lolo` source facts the lowered program cannot carry, as `[{ code, path, message, suggestion, severity }]`. An authored source with output is written there with its catalogs and lazy behaviors; without output, a program with lazy behaviors or locales is refused. With stamp:true and the absolute path of a `.orb`, the program stamped with V4 identity as `orb stamp` prints it, `{ program, text }`; `prior` (a `.orb` path) keeps ids stable, `imports` (a directory) resolves cross-file `uses` id edges, `output` also writes the text to that file. With references:true and the absolute path, `{ program, references }`: the program as it reads before resolution, and every trait or orbital reference its resolution resolves (those inside the imports included, in resolution order) as `{ kind: "trait" | "orbital", alias, name, path, callSite, declaration }` — the reference as written, and the upstream declaration it resolved to, loaded as an import with `@config.X` still deferred; `path` is the call-site path in the file that holds the reference. With loaded:true and the absolute path, `{ files }`: the sorted paths of every file resolving the text read, the program\'s own (as given) and each file it reaches through `uses` at any depth, each once (the imports inspect answers, without the models inspect builds from them).',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: union(SEXPR, shape({ program: SEXPR, text: STRING, loadedResolved: BOOLEAN, programPath: STRING }, ['loadedResolved', 'programPath'])),
    params: [{ name: 'text', type: 'string', description: '`.lolo` source' }, { name: 'inspection', type: shape({ inspect: BOOLEAN, anchors: BOOLEAN, loaded: BOOLEAN, embeds: BOOLEAN, resolve: BOOLEAN, stamp: BOOLEAN, references: BOOLEAN, path: STRING, output: STRING, version: NUMBER, prior: STRING, imports: STRING, findings: BOOLEAN, text: BOOLEAN, owners: BOOLEAN, placements: BOOLEAN, loadCheck: BOOLEAN, origin: BOOLEAN, hosts: BOOLEAN, guests: BOOLEAN, guestPaths: list(shape({ path: STRING, env: list(STRING) })), clientDropped: BOOLEAN }, ['inspect', 'anchors', 'loaded', 'embeds', 'resolve', 'stamp', 'references', 'path', 'output', 'version', 'prior', 'imports', 'findings', 'text', 'owners', 'placements', 'loadCheck', 'origin', 'hosts', 'guests', 'guestPaths', 'clientDropped']), description: 'Optional inspection (inspect, path, version, anchors), loaded-file listing (loaded, path), embed listing (embeds), source findings (findings), resolution (resolve, path, output, text, owners, placements, loadCheck, origin), stamping (stamp, path, prior, imports, output) or reference pairing (references, path) request', optional: true }, EMIT_OPTIONS],
    example: '["program/read", "@entity.draft", { "emit": { "success": "READ", "failure": "READ_FAILED" } }]',
  },
  'program/print': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Format a quoted program as `.lolo` source text. With `source`, format that authored `.lolo` text instead (comments kept, the bytes `orb format` prints; `.orb` JSON prints with sorted keys) and the program is not read: `node` prints the one construct at a path (`orbitals[0].traits[2]`, `orbitals[0].entity.fields[1]`), `nodes` every construct a path with `[*]` matches, as a list. With `target` (`orb`, `lolo`, `ts`, `py` or `manifest`) and the absolute `path` of a `.lolo` or `.orb`, what `orb emit <target> <path>` prints, `{ text, stderr }` (`stderr` the notes it prints on stderr); `section`, `format`, `only`, `map`, `inspectSource`, `documentVersion`, `unit`, `signKey` and `keyId` are its flags, and `output` / `out` / `map` write the files the command writes (then `text` is empty). `target` excludes `source`, `node` and `nodes`.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: union(STRING, list(STRING), shape({ text: STRING, stderr: STRING })),
    params: [
      { name: 'program', type: { kind: 'sexpr' }, description: 'A quoted program (not read when `source` is given)' },
      { name: 'options', type: openShape({ source: STRING, node: STRING, nodes: STRING, target: STRING, path: STRING, section: STRING, format: STRING, only: STRING, map: BOOLEAN, output: STRING, inspectSource: STRING, documentVersion: NUMBER, unit: STRING, out: STRING, signKey: STRING, keyId: STRING }), description: 'Authored `source` to format, at one `node` path or every `nodes` match, or the `orb emit` form (`target`, `path` and its flags)', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/print", null, { "source": "@entity.text", "node": "orbitals[0].traits[0]" }, { "emit": { "success": "PRINTED", "failure": "PRINT_FAILED" } }]',
  },
  'program/eval': {
    module: 'program', category: 'std-program',
    // emit key order: effect/program_eval.rs:23
    emitKeys: ['success', 'failure'],
    minArity: 1, maxArity: 3,
    description: 'Validate a program (`.orb` IR) at the 0-error / 0-warning bar and write it into the workspace (default `orbitals/<name>.orb`, or the project named by `into`). Success carries `{ behavior, traits, value }` — where the program was written, its traits as values, and the program itself as a behavior value; failure carries the validator errors as data. A `prior` program keeps ids stable across a re-evaluation. With `generate` (alone) and a null program, what `orb compile` does and prints: the program at the absolute `path` is validated, then the `shell` shell writes the project into the absolute `output`; success carries `{ lines, files, warnings, nextSteps }`, `lines` being the report `orb compile` prints.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: union('EvaluatedProgram', shape({ lines: list(STRING), files: NUMBER, warnings: list(STRING), nextSteps: list(STRING) })),
    params: [
      { name: 'program', type: { kind: 'sexpr' }, description: 'A quoted program' },
      { name: 'options', type: openShape({ into: STRING, prior: { kind: 'sexpr' }, final: BOOLEAN, workspace: STRING, generate: GENERATE_OPTIONS }), description: 'An optional target project (`into`) and prior program (`prior`), or the `orb compile` form (`generate`)', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/eval", "@entity.program", { "emit": { "success": "BUILT", "failure": "BUILD_FAILED" } }]',
  },
  'program/validate': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Validate a program (`.orb` IR) at the same 0-error / 0-warning bar as `program/eval`, without writing anything. Success always carries `{ valid, errors, warnings }`: `valid` is true only when both lists are empty, each finding is `{ code, message, path?, line?, column? }`. A `prior` program keeps ids stable.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: union(ValidationReport, shape({
      valid: BOOLEAN,
      errors: list(openShape({ code: STRING, message: STRING })),
      warnings: list(openShape({ code: STRING, message: STRING })),
    })),
    params: [
      { name: 'program', type: { kind: 'sexpr' }, description: 'A quoted program' },
      { name: 'options', type: openShape({ prior: { kind: 'sexpr' }, final: BOOLEAN, report: BOOLEAN, path: STRING, denyWarnings: BOOLEAN, catalogs: BOOLEAN, prepare: BOOLEAN, patterns: STRING, services: STRING, findings: list(shape({ code: STRING, path: STRING, message: STRING, suggestion: STRING, severity: union(lit('error'), lit('warning')), validValues: list(STRING) }, ['suggestion', 'validValues'])) }), description: 'An optional prior program (`prior`); or `{ report: true, path, denyWarnings?, patterns?, services?, findings? }`: the report `orb validate --json` prints for the file at the absolute `path` (the program argument is not read); each of `findings` (a std lint\'s) joins the errors or warnings by its severity, positioned through the same source map; `{ report: true, path, catalogs: true, denyWarnings? }` answers the program\'s `ORB_I18N_*` catalog findings alone, as the full report carries them (the check for a change to catalogs only; takes no `patterns`, `services` or `findings`); `{ report: true, path, prepare: true, denyWarnings?, patterns?, services? }` answers the report without lint findings and holds the work up to them for the program\'s next report, which places the lint\'s `findings` in it while every file it read is unchanged (run it beside the lint; takes no `findings` or `catalogs`)', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/validate", "@entity.program", { "emit": { "success": "CHECKED", "failure": "CHECK_FAILED" } }]',
  },
  'program/prove': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Prove the spec propositions of a program (`@invariant` on an entity, `@holds` on a state, `@ensures` on a transition) with the kernel\'s prover, and answer each one the program cannot be shown to keep: `{ findings }`, each `{ verdict, reason, counterexample?, site, proposition }`. `verdict` is `violated` (the evaluator confirmed `counterexample`, the bindings that break it) or `unproved` (the prover could not decide; `reason` says why, and `counterexample` is the possible one when it found one); a proposition that is proved is no finding. `site` names where it is owed, `proposition` is the proposition (`kind` row, state or transition, the names it belongs to, and its `expr`). The program is proved as given, or with `{ path }` (absolute) the file is resolved first and the program argument is not read.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ findings: list(PROVE_FINDING) }),
    params: [
      { name: 'program', type: { kind: 'sexpr' }, description: 'A quoted, resolved program (null when `path` names the file)' },
      { name: 'options', type: shape({ path: STRING }, ['path']), description: 'Optional `{ path }`: the absolute path of the file to resolve and prove', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/prove", "@entity.program", { "emit": { "success": "PROVED", "failure": "PROVE_FAILED" } }]',
  },
  'program/os-grants': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Check the `os/` grants of a program statically with the kernel\'s own requirement derivation and coverage, and answer typed findings: `{ findings }`, each `{ code, orbital?, call?, entry?, site, grant?, app?, argument?, via?, bounded? }` (`bounded` on a missing finding: false when the target is a host chosen per call, true for a literal target). `code` is `missing` (the call at `site` needs `entry` and the grants of `orbital` do not cover it; `grant` is the entry that would, `app` says the app-level bracket takes it too), `unused` (the granted `entry` is used by no call of `orbital`, or of the program when `orbital` is absent), `entry-invalid` (`entry` is the problem with a declared entry that can match nothing) or `target-not-static` (argument number `argument` of `call` is computed, so its grant cannot be checked). With `{ final: true }` the finished program is checked, where a config-fed target is a literal: `via` is `config` for a missing grant of a value the knob can hold, `config-unresolvable` for a read of config the pass cannot resolve, `computed-path` for a computed path no grant can cover. The program is checked as given, or with `{ path }` (absolute) the file is resolved first and the program argument is not read.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ findings: list(OS_GRANT_FINDING) }),
    params: [
      { name: 'program', type: { kind: 'sexpr' }, description: 'A quoted, resolved program (null when `path` names the file)' },
      { name: 'options', type: shape({ path: STRING, final: BOOLEAN }, ['path', 'final']), description: 'Optional `{ path?, final? }`: the absolute path of the file to resolve and check; `final` checks the finished program', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/os-grants", "@entity.program", { "emit": { "success": "GRANTS_CHECKED", "failure": "GRANTS_FAILED" } }]',
  },
  'program/step': {
    module: 'program', category: 'std-program',
    minArity: 2, maxArity: 3,
    description: 'Play transitions of a program in one run of the kernel, each from the state it names, and return each request played: the request with its `result` circuit step — whether it fired, the arm that fired, every guard tried, each effect of the fired arm (`routed` when its failure went to its declared `emit.failure`), the events it emitted, and each `@ensures` of the arm judged by the kernel (`held`, `broken` with its counterexample bindings, or `inconclusive` with the reason). It also carries `outcomes`: every trait the dispatch cascade moved, in dispatch order, each `{ orbital, trait, event, from, to, arm, fired, effects, emitted }` (`event` is the event that trait handled, `arm` the arm that fired or null, `effects` that arm\'s effects as the top-level `effects` report them; the first is the requested trait, equal to the top-level fields). A request may seed its trait\'s entity row (`entity`: fields merged over the row before the event), override its trait\'s knobs (`config`: values over the declared config defaults, for that trait and the whole call, since `@config` folds into the program; two requests giving one knob different values are refused), run as an identity (`identity`: an identity row, `id` the subject, bound to the replay kernel\'s session for that step only; null or absent is the anonymous viewer) and pin the clock (`now`: the ms-epoch `@now` its dispatch reads); without them the request plays as before. Each result also carries `entityAfter`: the requested trait\'s entity row after the request. A request the kernel refuses to dispatch (its payload fails the declared input, a `per` key is invalid, and the like) is that request\'s result: `transitionFired` false, no effects or emits, the state it started from, and `failure` carrying the refusal; the later requests still play. A keyed os/* or http ask a step makes is left pending, reported among the effects and neither run nor failed, so no completion route fires; a later request plays its answer event (an unkeyed one fails, as with no host). With `options.live: true` the requests run on the native program host instead: their os/* and http asks are answered by this machine, and each request waits for its open calls to end; a request\'s `settleMs` cancels a call still open after that many milliseconds (live only), and without it the request waits with no cutoff. With `options.render`, each result also carries `rendered`: the slots its trait filled, walked by the kernel\'s render probe as typed node facts (pattern, renderer coverage, entity binding, `@trait` references) With `options.renderProps: true` (needs `render: true`) each rendered slot also carries `props`, the slot\'s content exactly as the kernel resolved it for a host to paint (`@entity` read after the step\'s `set`s, `let` bindings in scope, calls evaluated), and `fault` (`{ code, error }`) when the slot\'s repaint failed and it keeps its last paint.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: list(PLAYED_STEP),
    resultByOption: { option: 'report', results: { raw: RAW_STEP_REPORT } },
    params: [
      { name: 'program', type: { kind: 'sexpr' }, description: 'A quoted program' },
      { name: 'requests', type: { kind: 'array', of: { kind: 'object', fields: { orbital: 'string', trait: 'string', from: 'string', event: 'string' }, open: true } }, description: 'The transitions to play: `{ orbital, trait, from, event, payload, entity?, config?, identity?, client?, now?, settleMs?, credentials?, answers? }` each. `client: true` plays the request as an outside client sends it: an event no client can produce and no declared external input is refused before admission, as the client channel refuses it (G-CROSS-959), and the result is `transitionFired` false with `failure` `not-client-sendable: <message>`. `answers` (replay only) is a list of `{ operator, ok }` or `{ operator, error: { kind, message } }`, the host\'s plain answers to the os asks and client host asks (any `runsOn: client` op, such as `audio/clock`) the request\'s cascade makes: an ask takes the first unused answer naming its operator and the kernel unwraps, mints and routes it as it does live (a deferring op\'s answer arrives as its completion once the dispatch ends; a client host ask\'s answer fires the ask\'s declared success route with the ok fields and `key`, or its failure route with `{ error, kind, key }`, as a browser host returns it); an answer no ask takes refuses the request' },
      {
        name: 'options',
        type: openShape({ key: STRING, render: BOOLEAN, renderProps: BOOLEAN, live: BOOLEAN, cost: BOOLEAN, source: STRING, store: lit('memory'), report: lit('raw'), emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY, cancelled: EVENT_KEY }) }),
        description: 'Emit configuration ({ emit: { success, failure } }); `render: true` adds each result\'s `rendered` slot facts; `renderProps: true` (with `render: true`) adds each slot\'s resolved `props`; `live: true` runs the requests on the native host; `cost: true` adds each outcome\'s and each effect\'s `cost { startNs, ns, allocs, allocBytes }` (EXEC-COST-1); `source` names the program\'s own source file (absolute, or relative to the host\'s working directory), so it resolves with the imports and `locales/` catalogs beside that file rather than beside the copy it is handed; `store: "memory"` keeps the replay\'s rows in its own in-memory store instead of sending them to the program\'s declared `.lolo` store driver (refused with `live`); `report: "raw"` answers the kernel\'s cascade report unshaped, exactly what `orb execute --steps` prints, and each request needs only `trait` and `event` (it dispatches from the held state)',
        optional: true,
      },
    ],
    example: '["program/step", "@entity.program", [{ "orbital": "Editor", "trait": "Modes", "from": "NORMAL", "event": "KEY", "payload": { "key": "i" } }], { "emit": { "success": "STEPPED", "failure": "STEP_FAILED" } }]',
  },
  'program/inputs': {
    module: 'program', category: 'std-program',
    minArity: 0, maxArity: 2,
    description: 'Reflect the running program\'s declared external inputs, the events an outside client may send: `inputs` lists each with its orbital, trait, event, qualified `address`, description, declared `payloadSchema` and the JSON Schema of that payload (`parameters`), so a tool-calling model can be offered them as tools; `entities` lists the persisted entities `persist/read-named` accepts. An optional `{ select: [{ event, payload? }] }` also answers `selected`: the inputs those addresses (`EVENT`, `Trait.EVENT` or `Orbital.Trait.EVENT`, resolved from the calling trait) name, in order, each with the stated `payload` in place of its own; an address that is not a declared external input fails the call. Success carries `{ result: { inputs, entities, selected }, text }`. Nothing is filtered by caller: `program/dispatch` decides at dispatch. The same options can also ask for runtime reads, each answered only when asked: `{ state: orbital }` adds `state: { orbital, traits: [{ trait, entityId, state, entity }] }` (every running instance of that orbital\'s traits, with its entity; an orbital that is not registered fails the call; with `frames: true` beside it, each `entity` is instead the frame that trait\'s next step on that row reads, what `kernel/step` answers as `before`: a trait on no row with its declared defaults, a keyed row with its `id`, a trait on a `[shared]` entity with the shared row and its own `@intrinsic` fields, so a kernel that steps the guest itself can compare the rows it holds; `frames` without `state` fails the call), `{ stats: true }` adds `stats: { registeredSchemas, registeredTraits, activeInstances, cachedEntities, heldBytes?: { rows, frames, program, guests, arenas, resolvedCacheBytes }, traits: [{ trait, instances, sessions, entities, states: [{ state, instances }], processes: [{ process, instances }], waits: [{ on, instances }] }] }` (the kernel\'s counters; `processes` splits a trait\'s instances by the process holding them: `program`, `session`, `row`, an open store-ask `frame` or a `retiredFrame` whose ask was answered; `waits` splits them by what each waits on, `<process>: <operator> <first route>` of its oldest open keyed ask or `<process>: nothing`; `heldBytes`, the bytes of value data each table holds, is answered only for `{ stats: true, held: true }`, since counting it walks every value held, EXEC-COST-2), `{ turns: true }` adds `turns: [{ owner, entries, waits, waitedMs, heldMs, parkedMs }]` (each owner\'s dispatch turns so far, measured on the wall clock: the program kernel, each scheduler and each scheduler\'s row turn, with the entries that waited and the time waited, held, and held while parked on an ask, EXEC-CONC-10, and `steps: [{ owner, trait, event, count, ms }]`, the steps each owner kernel ran by trait and event with their wall time, costliest first, and `tables: [{ table, entries }]`, how many entries each kernel table holds now: `renders` (trait instances holding a render), `renderMaps` (their map memos), `frames`, `states` (trait instances), `deferredAsks` (open keyed asks), `sessions` (identities held), `endedSessions` and `mailboxes` (messages waiting for an owner, 0 with no owner pool)), `{ ended: [session] }` adds `ended: [session]`, those of the named client sessions the kernel has freed (EXEC-DIST-9), so a host program can drop what it keeps per client, `{ owners: true }` adds `owners: { traits: [{ trait, owner }], edges: [{ event, from?, to, triggers, keyed, crossing }] }` (whose state each trait is: `session` (one instance per viewer), `shared` (a boot trait or a store driver\'s, one program-wide instance) or `row` (a keyed trait, an owner per row); an edge is `crossing` when it is keyed or joins two owner classes, so its delivery is a message between owners, P-057), and `{ trace: n }` adds `trace`, the host\'s last `n` traced dispatch steps, oldest first (asked of the host, which keeps the trace; empty while tracing is off). With `{ guest: id }` (a session `program/open` answered to the asking session, another session\'s being refused `denied`) every question is asked of that guest session\'s program instead of the running one. `{ session: id }` (with `state`) reads that client session\'s instances instead of the program session\'s (EXEC-DIST-9): a session trait\'s instance in that session, with its frame; absent, the program session as before. With `{ guest }`, naming a `session` other than the asking step\'s own needs the grant `proc: { "introspect": [read] }`, else `denied`. `{ guest, schedule: true }` adds `schedule: [{ mailbox, kind, what, process }]`, the mailbox messages a served guest (`program/open { serve: true }`) started, in order: the owner kernel whose mailbox it was (`program` or `scheduler-<n>`, a kernel several owners share), the message kind (`dispatch`, `deliver`, `call`, `continue`, `completion`, `tick`, `due-tick`, `tick-pass`, `end-session`) and what it names (`<trait>:<event>`, a completion\'s `<kind>:<key>`) and the process that ran it (`program`, `session:<id>`, `<trait>#<row>`, as the recorded schedule spells it); a guest not opened with `serve` fails the call.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: openShape({
      inputs: list(openShape({ orbital: STRING, trait: STRING, event: STRING, address: STRING, payloadSchema: list(openShape({ name: STRING, type: STRING })), parameters: openShape({ type: STRING }) })),
      entities: list(STRING),
      selected: list(openShape({ orbital: STRING, trait: STRING, event: STRING, address: STRING, payloadSchema: list(openShape({ name: STRING, type: STRING })), parameters: openShape({ type: STRING }) })),
      state: openShape({ orbital: STRING, traits: list(openShape({ trait: STRING, entityId: STRING, state: STRING })) }),
      stats: shape({ registeredSchemas: NUMBER, registeredTraits: NUMBER, activeInstances: NUMBER, cachedEntities: NUMBER, heldBytes: shape({ rows: NUMBER, frames: NUMBER, program: NUMBER, guests: NUMBER, arenas: NUMBER, resolvedCacheBytes: NUMBER }), traits: list(shape({ trait: STRING, instances: NUMBER, sessions: NUMBER, entities: NUMBER, states: list(shape({ state: STRING, instances: NUMBER })), processes: list(shape({ process: STRING, instances: NUMBER })), waits: list(shape({ on: STRING, instances: NUMBER })) })) }, ['heldBytes']),
      turns: list(shape({ owner: STRING, entries: NUMBER, waits: NUMBER, waitedMs: NUMBER, heldMs: NUMBER, parkedMs: NUMBER })),
      steps: list(shape({ owner: STRING, trait: STRING, event: STRING, count: NUMBER, ms: NUMBER })),
      tables: list(shape({ table: STRING, entries: NUMBER })),
      ended: list(STRING),
      trace: list(openShape({ seq: NUMBER, seed: STRING })),
      schedule: list(shape({ mailbox: STRING, kind: STRING, what: STRING, process: STRING })),
    }),
    params: [
      { name: 'options', type: shape({ select: list(openShape({ event: STRING })), state: STRING, frames: BOOLEAN, stats: BOOLEAN, held: BOOLEAN, turns: BOOLEAN, ended: list(STRING), trace: NUMBER, guest: STRING, session: STRING, owners: BOOLEAN, environment: union(BOOLEAN, STRING), credentials: union(BOOLEAN, STRING), denials: BOOLEAN, schedule: BOOLEAN }, ['select', 'state', 'frames', 'stats', 'held', 'turns', 'ended', 'trace', 'guest', 'session', 'owners', 'environment', 'credentials', 'denials', 'schedule']), description: 'An optional selection (`select`) of inputs to reflect with a stated payload, and the runtime reads to add: `state` (an orbital; with `frames: true` each entity is the frame that trait\'s next step reads), `stats`, `turns`, `ended`, `owners`, `trace` (a step count); `guest` (a session id from `program/open`) reflects that guest session instead of the running program, and with it `environment` and `credentials` (true: each one the guest declares, masked; a name: that one\'s value) and `denials` (true: every denied answer the guest was given) read what the guest holds (grant kernel: { "guest": [declared] }); `session` (a client session id) reads `state` in that session; `schedule` (true, with `guest`) reads the schedule a served guest ran', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/inputs", { "select": [{ "event": "Chat.ADD_NOTE" }] }, { "emit": { "success": "INPUTS_KNOWN", "failure": "INPUTS_FAILED" } }]',
  },
  'program/open': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Open a guest session: run a resolved program (what `behavior/resolve` answers, the input `program/step` takes) in isolation from the running program, with its own states, rendered slots and emitted events. Success carries `{ result: { guest, states, rendered, emitted, outcomes, rejections? } }`: `guest` is the session id to pass to `program/dispatch`, `program/inputs` and `program/close` as their `guest` option, `states` the current state of each trait, `rendered` the content each slot shows (`{ slot, trait, embedded, content }`, `embedded` true when another trait on the guest\'s page embeds the painting trait (`@trait.X`), whether or not the page also lists it, so its paint belongs inside that trait and never in the slot), `emitted` the events the opening raised, and `outcomes` each transition considered (`{ trait, event?, from, to, fired, owner, crossing, ownerId?, session? }`). What mounts: the traits of the program\'s `boot` endpoints and of the routed page only, the page `options.route` names, else the `[initial]` page, else the first route page (a trait on another page mounts on `program/navigate`), as a route mount: the guest\'s `$MOUNT` listeners hear `{ page, route, traits, entities }` first (EXEC-SEED-7); `embedded` follows the routed page. The program value may carry `lazyPrograms: { <orbRef>: <resolved program> }`, the programs of its `uses lazy` pages, or `lazySource: { behavior }`, the installed behavior they are read from one at a time through the host (`behavior/resolve { lazy }`; refused `unsupported` under a host with no guest hosting, `invalid` with both); either way a lazy program loads only when `program/navigate`, a request or the viewer (`program/lazy`) first needs it, and is prepared as the guest\'s own program is (its grants, a mocked guest\'s stores). The options take `route`, `rows`, `grants` (an os grants object in IR form) and `arenas` (a list of the opener\'s shared Arenas). Without either the guest has no host ports: its `os/*`, `http` and service asks fail. With them the opening orbital needs the grant `kernel: { "guest": [spawn] }` and must hold every grant it passes (a grant not covered is refused, the missing grants named); the guest\'s asks are then answered by a host holding only those grants, and each listed arena is shared with it (only those arenas may later cross in a dispatch payload). A failure carries `{ error, errors? }`. Runs on the server. With `local: true` the guest opens inside the kernel the step runs on (a browser for a `[client]` trait), over its own in-memory rows, with no host and no grants: `grants`, `arenas`, `declared`, `split`, `program`, `cwd` and `env` are refused. Every later call on that guest (`program/dispatch`, `program/navigate`, `program/lazy`, `program/close`) must carry `local: true` too. `role` is "server" unless "client" is named (the kernel a browser host embeds, which must name its `clientId`); `client` is true unless false (false needs `split: true`); `mount` is true unless false. A server-role open that is not `local` must name `integrations`, "live" or "mock" (absent is refused `invalid`); a `local` guest that names none is live. `rows` are creates of the opener program: each is judged by its entity\'s `@create` as a program step before that entity\'s rows are written, and a refused row fails the open. Of the guest\'s client effects, only its paints (`rendered`), its navigations and its host asks reach the opener. A guest belongs to the session that opened it: every operator taking its handle refuses any other session `denied` (EXEC-CONC-7).',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: openShape({
      guest: STRING,
      states: mapOf(STRING, STRING),
      rendered: list(shape({ slot: STRING, trait: STRING, orbital: nullable(STRING), embedded: BOOLEAN, content: SEXPR })),
      emitted: list(openShape({ event: STRING })),
      outcomes: list(GUEST_OUTCOME),
      access: openShape({ verdict: STRING, signIn: STRING, returnTo: STRING, viewer: STRING }),
      rejections: list(openShape({ code: STRING })),
      hostAsks: list(GUEST_HOST_ASK),
      framesProtocol: NUMBER,
    }),
    params: [
      { name: 'program', type: SEXPR, description: 'A resolved program (`.orb` IR), as `behavior/resolve` answers' },
      { name: 'options', type: shape({ route: STRING, grants: GUEST_GRANTS, arenas: list('Arena'), rows: list(shape({ entity: STRING, rows: list(mapOf(STRING, SEXPR)) })), env: mapOf(STRING, nullable(STRING)), mount: BOOLEAN, kernel: union(lit('native'), lit('lolo')), stepBudget: NUMBER, serve: BOOLEAN, path: STRING, program: union(BOOLEAN, lit('declared')), split: BOOLEAN, log: mapOf(STRING, STRING), drawSeed: STRING, clientKernel: shape({ trait: STRING, mount: list(STRING), program: SEXPR }, ['mount', 'program']), local: BOOLEAN, declared: BOOLEAN, withhold: list(union(lit('listen'), lit('self-signal'))), integrations: union(lit('live'), lit('mock')), cwd: STRING, role: union(lit('server'), lit('client')), topology: union(lit('carries'), lit('holds')), clientId: STRING, client: BOOLEAN, trace: shape({ capacity: NUMBER, everyMs: NUMBER }) }, ['route', 'grants', 'arenas', 'rows', 'env', 'mount', 'kernel', 'stepBudget', 'serve', 'path', 'program', 'split', 'log', 'drawSeed', 'clientKernel', 'local', 'declared', 'withhold', 'integrations', 'cwd', 'role', 'topology', 'clientId', 'client', 'trace']), description: 'The guest options: `serve` (true: a test-only served guest, refused on every kernel but a replay kernel (`program/step`, as `orb goldens` runs it) and for a guest with a host of its own: its owners are served in this process, each dispatch into it runs through its owner\'s mailbox on the canonical schedule (mailboxes in the order they became ready, on one thread), and `program/inputs { guest, schedule: true }` reads the schedule that ran; its open mount runs in place, as an unserved guest\'s does), `path` (the absolute path of the program file to open, the program argument being null), `program` (true: the guest holds the program port, which needs the grant kernel: { "guest": [spawn, program] }; "declared": only when its own program declares that grant), `split` (true: the guest\'s viewer runs its client program, answered as `client`: finished JSON text to hand on, a repeated part written once by `$def`), `client` (false, with `split: true`: the answer carries no `client` program, for an opener whose viewers load their client from elsewhere; default true), `log` (text tags every log line of the guest carries), `drawSeed` (non-empty text: the guest\'s draw operators take their bytes from the stream it seeds), `clientKernel` (with kernel "lolo": `{ trait, mount?, program? }`, the `.lolo` kernel a client program dispatches through), `local` (see above), `declared` (true: the guest also holds the grants its own program declares, narrowed to the opener\'s), `withhold` ("listen", "self-signal": grant kinds the guest never holds, whatever it declares), `integrations` ("live", the default, or "mock": the guest\'s integrations and stores are mocked), `cwd` (a live guest\'s working directory, covered by the opener\'s fs grant), `role` ("client": the program opened as the kernel a browser host embeds, taking only `topology` ("carries", the default, or "holds": whether its host carries the circuit state or holds it), `route`, `mount` false, `drawSeed` and `clientId` (the browser session it is, default "client"); nothing mounts and the answer names the seeds and route a host mounts with program/dispatch, and `framesProtocol`, the frame protocol the legs it plans declare; absent or "server": as described here), `stepBudget` (the unit step budget the guest\'s kernel runs on, EXEC-EVAL-13, a whole number above 0; absent: its host\'s; a guest that runs on a host of its own takes its host\'s and is refused one), `kernel` ("lolo": a split guest\'s answer names `browserRuns`, the `[client]` traits its viewer runs, which a `.lolo` kernel leaves to the browser as the guest\'s own kernel does; the guest\'s host holds every completion for a `.lolo` kernel to run instead of running it, handed out as `runs` on `program/live { kind: "guest" }` items, each `{ run, trait, event, payload, entityId, failure, key, clientId }` and run as a leg with `program/dispatch { lolo: "begin", run }`; a guest with no host of its own is refused; absent or "native": its host runs them), `mount` (false: open the guest without running its mount, and answer `seeds`, the boot and routed traits\' lifecycle steps it would have run as `[{ trait, event }]`, and `route`, for a kernel that runs them itself; default true), `route` (the path of the page to mount besides the boot traits; absent: the `[initial]` page, else the first route page), `grants` (the os grants the guest\'s asks are answered under), `arenas` (shared Arenas of the opener the guest may use) and `rows` (`[{ entity, rows }]`, written into the guest\'s store before its page mounts, each row checked against its entity; an undeclared entity or a misfit row refuses the open; each row is a create of the opener program judged by the entity\'s `@create`) and `env` (variables set for this guest alone, null unsets one, each covered by the env grant of the opener), and `trace` (`{ capacity, everyMs }`, two whole numbers above 0 and nothing else: `capacity` is the most hops a kernel keeps undelivered, and `everyMs` is how many milliseconds a split guest\'s client program waits, from the first hop it has not yet posted, before it posts the hops its own kernel kept, its `client` program carrying both numbers; the guest keeps its own hops from its first one, the boot mount included, for the session that opened it to read with `program/live { kind: "trace", hops: true, guest }`; only that session may read them; the work of receiving a trace is not part of the trace); all optional. The `access` in the answer is the page access verdict: a denied page mounts nothing', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/open", "@entity.program", {}, { "emit": { "success": "OPENED", "failure": "OPEN_FAILED" } }]',
  },
  'program/navigate': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 2,
    description: 'Open a route in a guest session `program/open` answered to the asking session (no other may use it): load the lazy program that serves `route` (one the opened program value carried in `lazyPrograms`), write `rows` (`[{ entity, rows }]`, each row checked against its entity, an undeclared entity or a misfit row refuses the call) into the guest\'s store, then mount the traits of the page `route` resolves to (the `[notFound]` page for an unmatched route) that the guest has not mounted yet, each once, as a route mount whose `$MOUNT` listeners hear `{ page, route, traits, entities }` first, on every navigate (EXEC-SEED-7); navigating to a route already mounted mounts no trait again, unless `remount` is true: then every trait of that page runs its lifecycle event again, mounted or not (a host re-runs the page after the identity of the guest session changed). The rows are written before the mount, so the traits\' INIT fetches read them. Success carries the record `program/open` answers: `{ result: { guest, states, rendered, emitted, outcomes, rejections? } }`, covering only what this call mounted, with `embedded` following the route navigated to. A failure carries `{ error }` (an unknown guest, a lazy page the opened program did not carry, a bad row). Runs on the server, inside the asking dispatch. With `local: true` in its options the guest runs in the kernel the step runs on (a browser for a `[client]` trait) instead of on the server.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: openShape({
      guest: STRING,
      states: mapOf(STRING, STRING),
      rendered: list(shape({ slot: STRING, trait: STRING, orbital: nullable(STRING), embedded: BOOLEAN, content: SEXPR })),
      emitted: list(openShape({ event: STRING })),
      outcomes: list(GUEST_OUTCOME),
      access: openShape({ verdict: STRING, signIn: STRING, returnTo: STRING, viewer: STRING }),
      rejections: list(openShape({ code: STRING })),
      hostAsks: list(GUEST_HOST_ASK),
    }),
    params: [
      { name: 'options', type: shape({ guest: STRING, route: STRING, rows: list(shape({ entity: STRING, rows: list(mapOf(STRING, SEXPR)) })), remount: BOOLEAN, mount: BOOLEAN, local: BOOLEAN, crumb: STRING }, ['rows', 'remount', 'mount', 'local', 'crumb']), description: 'The session id `program/open` answered (`guest`), the path to open (`route`), the optional `crumb` of the navigate (the route mount carries it to the `$MOUNT` listeners of the page, EXEC-SEED-7), `local` (true: the guest `program/open { local: true }` opened in the kernel the step runs on), the optional `rows` to seed before its traits mount, `mount` (false: run none of the page\'s seeds and answer them as `seeds` `[{ trait, event }]`, for a `.lolo` kernel to run; they count as mounted), and `remount` (true: run every trait of the page again, not only those not mounted yet). The `access` in the answer is the page access verdict: a denied route mounts nothing and answers `page: []`' },
      EMIT_OPTIONS,
    ],
    example: '["program/navigate", { "guest": "@entity.guest", "route": "/list", "rows": [] }, { "emit": { "success": "NAVIGATED", "failure": "NAVIGATE_FAILED" } }]',
  },
  'program/lazy': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 2,
    description: 'Answer the client program of one lazy page of a split guest (`program/open { split: true }`), for its viewer\'s kernel to load when a route first needs it (EXEC-LOAD-2): `file` is the page\'s `orbRef` in the client program\'s `lazyPages`, and the guest answers from the lazy programs the opened program value carried in `lazyPrograms`, or reads it through its host from the behavior `lazySource` names. A split guest\'s open hands its viewer no lazy program. Success carries `{ result: { file, program } }`. A failure carries `{ error, kind }`: `not-found` for a file the guest does not carry, `invalid` for a guest that is not split (its viewer runs nothing). Runs on the server. With `local: true` in its options the guest runs in the kernel the step runs on (a browser for a `[client]` trait) instead of on the server.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ file: STRING, program: SEXPR }),
    params: [
      { name: 'options', type: shape({ guest: STRING, file: STRING, local: BOOLEAN }, ['local']), description: 'The session id `program/open` answered (`guest`), the lazy page\'s file (`file`, its `orbRef`) and `local` (true: the guest `program/open { local: true }` opened in the kernel the step runs on)' },
      EMIT_OPTIONS,
    ],
    example: '["program/lazy", { "guest": "@entity.guest", "file": "lazy/Late.orb" }, { "emit": { "success": "LAZY_LOADED", "failure": "LAZY_FAILED" } }]',
  },
  'program/close': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 2,
    description: 'Close a guest session `program/open` answered to the asking session (no other may use it), dropping its state. Success carries `{ result: { closed: true } }`. A failure carries `{ error }` (an unknown or already closed session). Runs on the server. With `local: true` in its options the guest runs in the kernel the step runs on (a browser for a `[client]` trait) instead of on the server.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ closed: BOOLEAN }),
    params: [
      { name: 'guest', type: STRING, description: 'The guest session id `program/open` answered' },
      EMIT_OPTIONS,
    ],
    example: '["program/close", "@entity.guest", { "emit": { "success": "CLOSED", "failure": "CLOSE_FAILED" } }]',
  },
  'program/self': {
    module: 'program', category: 'std-program',
    minArity: 0, maxArity: 1,
    description: 'Reflect the running program: the resolved program (`.orb` IR) the calling orbital belongs to, read-only. Success carries `{ value, key }` with the program as `value`. For a std program composed into an app that must read the app it runs in (std-mock-seed seeds the app\'s own entities from it). With `{ loaded: true }` (no `guest`) it is answered by the kernel the step runs on, with the program that kernel loaded: in a browser the client program it runs. With `{ mounted: true }` it instead answers the mounted orbital of the asking session as a tree (EXEC-DIST-15), answered by the kernel the step runs on, so it runs in a browser trait too: `result` is `{ page, traits }`, `page` the page the session\'s last route mount opened and `traits` that kernel\'s `boot` endpoint traits, then the page\'s own traits that no mounted trait embeds, each followed depth first by the traits it embeds (`@trait.X`) in the order first met, a trait embedded in several places at the first, then the traits of another orbital the page talks to by events (`linked`: one delivery wire from a mounted trait into an orbital no mounted trait belongs to, then every wire inside that orbital), and `wires` every delivery between two listed traits as `{ from, to, event, triggers }`. Each is `{ trait, orbital, parent, depth, embeddedIn, renders, linked, observer, stepsIn, linkedEntity, instances: [{ entityId, state }], states: [{ name, isInitial, isTerminal }], transitions: [{ index, from: [string], to, event, guarded, emits: [string] }], emits: [string], listens: [{ event, triggers }] }`, where `embeddedIn` names the parent states whose transitions show it `renders` says whether the trait paints a slot, `observer` marks the asking trait and, transitively, every trait that listens to an observer (a view that traced them would trace its own work), and `stepsIn` is `browser` or `server`, where a trace subscription of it runs (EXEC-DIST-14), and `instances` holds each running instance of it in the asking session with its current state. A session that has opened no page is a failure. With `{ mounted: true, guest }` (a handle `program/open` answered) it answers that guest\'s mounted orbital from the guest\'s own kernel, on the server where the guest was opened. With `{ guest }` alone it answers the program that guest was opened from, as the guest\'s kernel registered it, so an opener reads it by handle instead of holding a copy.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: 'sexpr',
    params: [{ name: 'options', type: shape({ key: STRING, emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY, cancelled: EVENT_KEY }), guest: STRING, loaded: BOOLEAN, mounted: BOOLEAN }, ['key', 'emit', 'guest', 'loaded', 'mounted']), description: 'Emit configuration ({ emit: { success, failure } }) and the reflection: `loaded` (true: the program the kernel the step runs on loaded), `mounted` (true: the asking session\'s mounted orbital as a tree), `guest` (a handle program/open answered: that guest\'s program, or with `mounted` its mounted orbital)', optional: true }],
    example: '["program/self", { "emit": { "success": "PROGRAM_KNOWN", "failure": "PROGRAM_FAILED" } }]',
  },
  'program/host-ask': {
    module: 'program', category: 'std-program',
    host: 'substrate',
    minArity: 1, maxArity: 1,
    description: 'Relay a client host ask a guest made (one `hostAsks` item\'s `ask` text) to this viewer\'s own host, which answers it as if this viewer had asked it, and answer `{ answer }`: the host\'s outcome as text, for `program/dispatch { ask, answer } { guest }` to return into the guest. Refused by name when the ask is not text a guest wrote, names an identity (`std-auth`) ask, another relay, or an op that is not a client host ask. Resolves via the trailing { emit } envelope. Success payload: { answer }. Failure kind: invalid (the ask is refused), unavailable (the host has no such action).',
    hasSideEffects: true, runsOn: 'client', returnType: 'void',
    effect: {
      kind: 'custom',
      produces: shape({ answer: STRING }),
      failure: 'substrate',
    },
    params: [
      { name: 'ask', type: STRING, description: 'The ask text a guest answer carried in `hostAsks`' },
    ],
    example: '["program/host-ask", "@payload.ask", { "emit": { "success": "ASK_ANSWERED", "failure": "ASK_REFUSED" } }]',
  },
  'program/dispatch': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 4,
    description: 'Dispatch one declared external input AS THE ASKING SESSION\'S IDENTITY, through the ordinary dispatch: its guards, grants and entity policies apply, never a bypass. The address is `EVENT`, `Trait.EVENT` or `Orbital.Trait.EVENT` (resolved from the calling trait) and must name a declared external input; the arguments are the payload object or its JSON text (absent or empty is `{}`). An optional `{ schema: [field] }` holds the arguments to a stated payload before dispatch. Success carries `{ value, key }`, `value` the outcome the model is answered with: `{ ok: true, emitted: [{ event, payload? }] }`, or `{ ok: false, error }` for a refusal (an undeclared input, arguments that are not a JSON object, `{ error, issues }` when they miss the schema) or a dispatch that did not take effect (a rejection code, a failed guard, a failed effect, no transition). Given one options object `{ inbound: name, body?, headers?, clientId? }` in place of the address, it instead delivers `body` (text) and `headers` (`{ name: text }`) to the program\'s inbound handler `name` through the kernel\'s inbound route, credential check and answer path, as a request to `/api/hooks/<name>` is delivered, and success carries the handler\'s answer `{ status, body }` (an undeclared name is the kernel\'s 404 answer, not a failure). With `clientId` the handler runs as that session\'s viewer dispatches to it, so its `@user` is the identity bound to the session (the anonymous viewer when none is); naming a session other than the asking step\'s own needs the grant `proc: { "mailbox": [post] }` on the calling orbital, else the call is refused `denied`; with `{ guest }`, a `clientId` or `session` naming another session needs the same grant. The delivery runs inside the asking dispatch, so an answer only a later completion would carry is not waited for: the answer is what the delivering dispatch settled. The options may instead describe an event request, as the HTTP dispatch routes carry it: `orbital` and `event` (required, and the address must be `orbital.targetTrait.event`), `targetTrait` (absent: the orbital\'s handlers are discovered, or `traits: [{ trait, from, event? }]` run as declared, an empty list being the inert `no-dispatchable-traits` rejection), `entityId` (default `default`), `mount: [{ trait, event }]` (a lifecycle batch), `route` (the path a mount batch opens: the kernel announces its `$MOUNT` first, EXEC-SEED-7), `input: true` (only a declared external input runs, otherwise the `not-an-external-input` rejection), `client` (whose request it is, stated by the door that received it, deny by default: `true`, or `wire: true` with no `client`, is an outside client\'s, where only an event the client side can produce or a declared external input runs, otherwise the `not-client-sendable` rejection, and an inbound hook\'s event is the `inbound-only-event` rejection; `false` states a door that is the program\'s own, such as std-mock-seed\'s seeding mount; a request with no `wire` and no `client` is the program\'s own; G-CROSS-959), `clientId` (the origin left out of the live broadcast), `locale`, `delivery` and `dispatchLog` (continuing a client-begun dispatch). The dispatch\'s `@user` is the identity bound to the session `clientId` names (the asking session without one); a `viewer` option is refused. Such a request is not limited to declared inputs; an empty text, record or mount list counts as absent. `wire: true` answers the whole `EventResponse` instead of the outcome, plus `failure`, the text of the outcome\'s `error`, when the dispatch did not take effect, and `stream: true` (with `wire`) adds `items: [{ type: event|effect|complete, data, timestamp }]`, the dispatch\'s emitted events and client effects in execution order followed by the response. A failure carries `errors: [{ code, status }]`: `ORBITAL_NOT_FOUND` 404, `LOCALE_NOT_DECLARED` 400, `NO_TRAIT` 400, `INVALID_REQUEST` 400, `EVENT_PROCESSING_ERROR`. With `{ guest: id }` (a session `program/open` answered to the asking session, another session\'s being refused `denied`) the event is dispatched into that guest session, acting as the guest\'s client: the address is `Orbital.Trait.EVENT` or `Trait.EVENT` (or a bare `EVENT`, to every guest trait whose state handles it), on the keyed row `entityId` names when the options give one (EXEC-STEP-1a; absent or empty, each target\'s default row; not text, refused) and may name any event the guest trait handles, not only a declared external input; the payload is copied (an Arena crosses only if `program/open` shared it; any other sealed value is refused) and a `grants` option is refused (grants are given at `program/open`). An `entity` option (a record of field values) is merged over the addressed trait\'s `@entity` as `program/step`\'s `entity` seeds it: it becomes the trait\'s frame from that step on and is not undone after the step, whether or not the step transitions (a step refused once it runs keeps it too); the seed leaves the trait\'s state unchanged. A trait name the guest\'s program does not have gets no frame. It is taken only for a guest the asking session opened, only with the grant `kernel: { "guest": [spawn] }` on the calling orbital, and only by an unkeyed `Trait.EVENT` dispatch into a guest with no host and no grants; anyone else\'s guest or no spawn grant is refused `denied`, and no `guest` or any other shape of dispatch is refused `invalid`. The key decides the lane: unkeyed, the guest runs inside the asking dispatch and success carries `{ result: { states, rendered, emitted, outcomes, rejections? } }`, the same record `program/open` answers; keyed, the guest runs on its own lane on a host thread (gated by the grant `kernel: { "guest": [spawn] }`) and that record arrives later as the keyed completion `{ result, text, key }`. A guest stands in for its browser (EXEC-ENDPOINT-3a), so a client host ask it makes (any `runsOn: client` op but the `std-auth` identity asks, which are its own) is listed in `hostAsks: [{ trait, op, ask }]` of the record, `ask` being text the kernel wrote; a viewer relays it with `program/host-ask`, and `program/dispatch { ask, answer } { guest }` returns the host\'s answer: the kernel fires the ask\'s declared success route with the answer\'s fields and `key`, or its failure route with `{ error, kind, key }`, on the trait that asked, as a browser host returns a host ask (EXEC-DIST-13). `{ ask, refuse: reason }` is an opener with no viewer: the failure route fires with kind `unavailable`. An ask made on a row frame cannot be returned yet and is refused. With `local: true` in its options the guest runs in the kernel the step runs on (a browser for a `[client]` trait) instead of on the server. A split guest\'s wire leg with `lolo: "begin"` stops before its dispatch so a `.lolo` kernel runs it (EXEC-METAL-7): the request is parsed, refused or released, its session admitted and its carried states and rows seeded as for any leg, and success carries `{ result: { leg, run, states } }`: `leg` the handle, `run` what the dispatch would run (`{ kind: "targeted", trait, event, payload, entityId }`, `{ kind: "mount", seeds, route, payload, entityId }` or `{ kind: "discover", traits, event, payload, entityId }`) and `states` the orbital\'s held trait states; a request answered before any dispatch carries `{ result: { answered } }`, the wire answer. The leg names its client (`clientId`); a leg continuing a delivered dispatch (`delivery`, `dispatchLog`) is refused. `kernel/step { leg }` commits its steps into the open leg, and `lolo: "finish", leg` answers it exactly as the host answers a leg it ran itself and closes it. `{ guest, lolo: "begin", run }` opens a leg for a completion the guest\'s host held (`program/open { kernel: "lolo" }`): `run` is `{ kind: "completion", trait, event, payload, entityId }`, and its finish hands the outcomes to the host, which pushes them to the viewer as a completion it ran itself, answering `{ completed: true }`. `{ guest, lolo: "begin", plain: true }` opens the plain dispatch of the address (each target its own seed, in the guest\'s program session) as a leg, `run` being `{ kind: "discover", traits, event, payload, entityId }`, and `{ guest, lolo: "finish", plain: true, leg }` answers it as the plain dispatch answers. A call carrying `lolo` names no event request, so its address is read only for a plain leg. `session: id` runs an unkeyed dispatch into a guest with no host in that client session (EXEC-DIST-9): a session trait steps that session\'s instance, and each outcome also carries `session` and `ownerId` (`session:<id>` for a session trait, a keyed row\'s `<trait>#<row>`, else the trait); it is refused on a keyed, granted, hosted or leg dispatch, and a client id (`clientId`) stays the event request\'s wire client. With `session`, `request: true` makes the call that client\'s request, run as a host runs one (EXEC-DIST-9, EXEC-DIST-18): admitted first by the kernel\'s own admission, where a request other than a mount to a session the guest never set up, or that ended, is refused with `errors: [{ code: "SESSION_ENDED", trait, event }]` and the kernel\'s text and runs nothing, and a mount (`mount: [{ trait, event }]` with the address `""`, an empty list too, or a lone `INIT`, `LOAD` or `$MOUNT`) sets the session up or revives it and is recorded in the guest\'s mount ledger; then run with the payload the host\'s request runs with, the params of `route` or, naming none, of the page the session opened, a key the payload carries winning; a mount runs as the route mount of `route`. `end: true` (the address `""`) ends that client session as a host ends one: everything it owned is dropped, its later requests are refused, and a `program/tick` named for it steps nothing in it. A dispatch into a guest refused for a keyed delivery whose `per` key is not a non-empty string carries `errors: [{ code: "key-invalid", trait, event }]` beside its text, the refusal\'s reason apart from its envelope id. Into a client-role guest (`program/open { role: "client" }`) the answer also carries `awaitingInit`, the `_awaitingInit` its legs carry (the server-backed traits of its mount still awaiting their lifecycle event), and a `Trait.EVENT` dispatch `seedRow`, the row its seed trait held before it ran (null when none).',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: openShape({ ok: BOOLEAN, error: STRING, rendered: list(shape({ slot: STRING, trait: STRING, orbital: nullable(STRING), embedded: BOOLEAN, content: SEXPR })), hostAsks: list(GUEST_HOST_ASK), emitted: list(openShape({ event: STRING })), awaitingInit: list(STRING), seedRow: SEXPR }),
    params: [
      { name: 'address', type: union(STRING, openShape({ inbound: STRING, body: nullable(STRING), headers: nullable(mapOf(STRING, STRING)) }), shape({ ask: STRING, answer: STRING, refuse: STRING }, ['answer', 'refuse'])), description: 'The input to dispatch: `EVENT`, `Trait.EVENT` or `Orbital.Trait.EVENT`; or an inbound delivery `{ inbound, body?, headers? }`; or, with `guest`, the answer to a client ask the guest made `{ ask, answer }` or `{ ask, refuse }`' },
      { name: 'arguments', type: STRING, description: 'The payload as JSON text, as a model sends it (a payload object is accepted too); absent or empty is no payload', optional: true },
      { name: 'options', type: openShape({ schema: list(openShape({ name: STRING, type: STRING })), wire: BOOLEAN, stream: BOOLEAN, input: BOOLEAN, client: BOOLEAN, orbital: STRING, targetTrait: STRING, entityId: STRING, event: STRING, traits: nullable(list(openShape({ trait: STRING, from: STRING }))), mount: list(shape({ trait: STRING, event: STRING })), route: STRING, clientId: STRING, order: nullable(shape({ by: STRING, number: NUMBER, floor: NUMBER })), sight: union(lit('hidden'), lit('visible'), lit('closing')), locale: STRING, delivery: openShape({ event: STRING }), dispatchLog: openShape({ prevEvents: list(openShape({ event: STRING })), prevStates: list(STRING) }), guest: STRING, cost: BOOLEAN, lolo: union(lit('begin'), lit('finish'), lit('settle'), lit('abandon')), leg: STRING, run: STRING, plain: BOOLEAN, session: STRING, request: BOOLEAN, end: BOOLEAN, local: BOOLEAN, reply: shape({ events: list(STRING), match: STRING, timeoutMs: NUMBER }), error: STRING, framed: BOOLEAN, framesSince: NUMBER, entityByTrait: mapOf(STRING, SEXPR), entity: mapOf(STRING, SEXPR), unmount: list(STRING), crumb: STRING }), description: 'An optional stated payload (`schema`) the arguments are checked against before dispatch, and the event-request options (`wire`, `stream`, `framed` (with `wire`: the answer\'s framed body, EXEC-DIST-16b), `input`, `orbital`, `targetTrait`, `entityId`, `event`, `traits`, `mount`, `unmount` (the traits an `$UNMOUNT` releases, EXEC-TICK-6), `route`, `crumb` (the crumb of the navigate that opened `route`, EXEC-SEED-7), `clientId`, `order` (the request\'s place among its client kernel\'s: `by` names the kernel, `number` counts its requests, `floor` is its lowest unanswered number, EXEC-CONC-8), `sight` (not a dispatch: what the page of the client is; while it is `hidden`, a session whose live stream closed is kept for the expiry its host declares, EXEC-DIST-9), `locale`, `delivery`, `dispatchLog`, `entityByTrait`, `framesSince` (the frames version the client holds: answers only the frames it misses, EXEC-DIST-7)); `guest` (a session id from `program/open`) dispatches into that guest session instead of the running program, `local: true` into the guest `program/open { local: true }` opened in the kernel the step runs on, `reply` (`{ events, match, timeoutMs }`, a keyed call only) waits for the first of `events` whose `match` field equals the dispatched payload\'s, `lolo: "settle", leg` hands the leg the completions its asks deferred and `lolo: "abandon", leg, error` closes a leg its `.lolo` kernel failed, and with `guest` `cost: true` adds each outcome\'s cost to the answer (EXEC-COST-1; a keyed guest dispatch is not measured) and `session` runs it in that client session, with `request: true` as that client\'s request (admitted, refused `SESSION_ENDED` or set up as a host does, with `route` and `mount`) or with `end: true` ending the session', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["program/dispatch", "@payload.address", "@payload.arguments", { "emit": { "success": "DISPATCHED", "failure": "DISPATCH_FAILED" } }]',
    targetOptions: ['orbital', 'targetTrait', 'event'],
  },
  'program/tick': {
    module: 'program', category: 'std-program',
    minArity: 0, maxArity: 1,
    description: 'Run one tick pass of the host now: every declared `[background]` tick that is due runs over its rows, as the host\'s own tick driver runs it (a tick that is not `[background]` runs only where a client mounts its trait, so a pass never fires one). The first pass of a host only captures its clock. Success carries `{ result: { ran: [{ trait, tick }] } }`, the ticks that ran, in order. For a server program answering a scheduler that wakes a host scaled to zero; who may ask is the program\'s own gate. With { guest } (a session program/open answered, with no host of its own) it runs one tick pass of that guest instead, on the asking step\'s clock: the guest\'s own clock finds the ticks due (the first pass only starts it), each runs over the guest\'s rows with its asks failing in place, and the answer is the guest\'s dispatch answer (states, outcomes, emitted, rendered) with ran; a hosted guest is ticked by its host (program/live { kind: "guest" }) and is refused. A guest belongs to the session that opened it (another session is refused `denied`). Naming a `session` other than the asking step\'s own needs the grant `proc: { "mailbox": [post] }`. With { guest, session } the pass runs in that client session (EXEC-DIST-9): an interval tick of a session trait steps that session\'s instance, and each outcome also carries `session` and `ownerId`. A deadline tick\'s due rows fire each in the session that armed it, whatever session the pass names (EXEC-TICK-9), one run per session; each `ran` row is `{ trait, tick, rows, session? }`, `rows` the rows it ran over (a deadline tick\'s due rows) and `session` the session it ran in when it has one.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: openShape({ ran: list(shape({ trait: STRING, tick: STRING, rows: list(STRING), session: STRING }, ['rows', 'session'])) }),
    params: [{ name: 'options', type: openShape({ key: STRING, emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY, cancelled: EVENT_KEY }), guest: STRING, session: STRING }), description: 'Emit configuration ({ emit: { success, failure } }); guest, a session program/open answered, ticks that guest instead; session, a client session id, runs that guest\'s pass in it', optional: true }],
    example: '["program/tick", { "key": "@payload.requestId", "emit": { "success": "TICK_RAN", "failure": "TICK_FAILED" } }]',
  },
  'program/resolve-rows': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 2,
    description: 'Resolve a row-set reference (`{ entityType, ids, total, query }`, the `ref` a rendered row set carries) against the store as it is now, FOR THE SESSION `clientId` NAMES (the asking dispatch\'s session without one): the entity\'s `@read` policy is applied for the identity bound to that session (the anonymous viewer when none is) inside the one resolver every renderer reaches, so a row they may not read is omitted, as is a row deleted since the reference was made. The identity is never stated by the call, only the session (EXEC-IDENTITY-1); `clientId` is the only option besides `key` and `emit`, and a `viewer` option or argument is refused. Success carries `{ result: { rows, total } }`; a malformed reference fails.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ rows: list(openShape({ id: STRING })), total: NUMBER }),
    params: [
      { name: 'reference', type: openShape({ entityType: STRING, ids: list(STRING), total: NUMBER }), description: 'The row-set reference to resolve' },
      { name: 'options', type: openShape({ clientId: STRING, key: STRING, emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY, cancelled: EVENT_KEY }) }), description: 'The session to resolve for ({ clientId }) and emit configuration ({ emit: { success, failure } })', optional: true },
    ],
    example: '["program/resolve-rows", "@payload.ref", { "clientId": "@payload.clientId", "key": "@payload.requestId", "emit": { "success": "ROWS_RESOLVED", "failure": "ROWS_UNRESOLVED" } }]',
  },
  'program/live': {
    module: 'program', category: 'std-program',
    minArity: 0, maxArity: 2,
    description: 'Subscribe to the host\'s live broadcast, the feed `orb serve`\'s `/api/events` stream carries (the success emits of `persist` and running calls\' messages, EXEC-QUEUE-13). Keyed with an `onMessage` route, each item a connection would receive arrives as that event `{ event, payload?, source, key }`, in order, until `cancel-call` names the key: a peer\'s row only when the identity bound to the `clientId` session may read it (the anonymous viewer when none is bound), never an item `clientId`\'s own request produced. Unkeyed, it is refused. For a server program pushing the feed to its clients; who may subscribe is the program\'s own gate. `kind: "trace"` with `traits` streams each dispatch that moved one of them instead (EXEC-DIST-14); `kind: "guest"` with a `guest` handle streams each tick pass of that hosted guest that painted something, shaped as a `program/dispatch` answer for it, until the guest closes (EXEC-ENDPOINT-3a).',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: openShape({ event: STRING }),
    params: [
      { name: 'subscription', type: openShape({ clientId: STRING, kind: STRING, guest: STRING, cost: BOOLEAN, since: STRING, traits: list(STRING), hops: BOOLEAN, capacity: NUMBER }), description: 'Whose feed it is: the `clientId` session, whose bound identity\'s `@read` filters peers\' rows and whose own items are left out, and `since` (the `id` of the last frame that session\'s stream carried: a reopened stream resumes after it); or `kind` (`trace`, `guest`) and what that kind streams; with `kind: "trace"`, `traits` names the traits whose dispatches it streams and `cost: true` adds each step\'s and effect\'s cost to this stream\'s items only (EXEC-COST-1)', optional: true },
      { name: 'options', type: openShape({ key: STRING, emit: openShape({ onMessage: EVENT_KEY, failure: EVENT_KEY }) }), description: 'The stream key (required) and its routes: { key, emit: { onMessage, failure } }; cancel-call with the key ends the stream', optional: true },
    ],
    example: '["program/live", { "clientId": "@payload.clientId" }, { "key": "@payload.streamKey", "emit": { "onMessage": "LIVE_ITEM", "failure": "LIVE_FAILED" } }]',
  },
  'persist/read-named': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 3,
    description: 'Read the rows of a persisted entity chosen at run time, through its `@read` policy for the current user (only the rows they may read), oldest first. The name must be one of the program\'s persisted entities, otherwise the effect fails with a typed `unknown-entity` error in `errors`. With `{ guest: id }` (a session `program/open` answered to the asking session, another session\'s being refused `denied`) the entity is one of that guest\'s persisted entities, read through the guest\'s own `@read` as the guest\'s own viewer (never the opener\'s row), or with `session` as that client session of the guest; a `session` other than the asking step\'s own needs the grant `proc: { "introspect": [read] }`, else `denied`. Success carries `{ result: { entity, count, rows }, text }`.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ entity: STRING, count: NUMBER, rows: list(openShape({ id: STRING })) }),
    params: [
      { name: 'entity', type: STRING, description: 'The persisted entity to read, by name' },
      { name: 'options', type: shape({ guest: STRING, session: STRING }, ['guest', 'session']), description: 'An optional `guest` (a session id from `program/open`) whose entity is read instead of the running program\'s, and with it `session` (a client session id of that guest) to read as', optional: true },
      EMIT_OPTIONS,
    ],
    example: '["persist/read-named", "@payload.entity", { "emit": { "success": "ROWS_READ", "failure": "ROWS_REFUSED" } }]',
  },
  'store/sample': {
    module: 'program', category: 'std-program',
    minArity: 1, maxArity: 2,
    description: 'Read up to `limit` raw rows of a persisted entity through the app\'s store and answer the named `fields` of each as cells `{ entity, field, value }` (a field a row lacks is a null value), and `misfits` `{ entity, id, field, reason }`, one for each field of a read row its declaration does not fit. The read has no row-shape check and no order, so a stored row that no longer fits its declaration is read, not refused. The entity\'s `@read` applies to the asking step as it does to a fetch: a refused read fails the call, and a scoped rule keeps only the rows it admits among the first `limit`, so fewer than `limit` can come back; `sampled` counts the rows read and `hidden` the rows `@read` withheld. A withheld row is still checked: `misfits` holds one entry per such row and field it does not fit, with an empty `id` and a `reason` naming only the entity and field. Only a program-session step may ask; a client session\'s step fails. With `guest`, the rows are the guest\'s, its own `@read` judging the guest\'s program-session viewer; only the session that opened the guest may name it. The entity must be one of the program\'s persisted entities, otherwise the effect fails with a typed `unknown-entity` error in `errors`. Success carries `{ result: { cells, misfits, sampled, hidden }, text }`.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: shape({ cells: list(shape({ entity: STRING, field: STRING, value: nullable(union(STRING, NUMBER, BOOLEAN)) })), misfits: list(shape({ entity: STRING, id: STRING, field: STRING, reason: STRING })), sampled: NUMBER, hidden: NUMBER }),
    params: [
      { name: 'request', type: shape({ entity: STRING, fields: list(STRING), limit: NUMBER, guest: STRING }, ['guest']), description: 'The persisted entity to sample, the fields to read of each row, the most rows to read, and (optional) the handle of a guest program opened by `program/open` whose store is read instead' },
      EMIT_OPTIONS,
    ],
    example: '["store/sample", { "entity": "Task", "fields": ["dueDate"], "limit": 50 }, { "emit": { "success": "SAMPLED", "failure": "SAMPLE_REFUSED" } }]',
  },
  'program/compose': {
    module: 'program', category: 'std-program',
    minArity: 2, maxArity: 3,
    description: 'Assemble programs into one app program, in the order given: pages, layout, event wiring and the app nav (core `composeAppFromFiles`). Success carries the composed program; it is not validated or written — pass it to `program/eval`.',
    hasSideEffects: true,
    runsOn: 'server',
    host: 'program',
    returnType: 'sexpr',
    params: [
      { name: 'programs', type: { kind: 'array', of: { kind: 'sexpr' } }, description: 'The programs to assemble, in roster order' },
      { name: 'options', type: shape({ appName: STRING, layout: union(lit('sidebar'), lit('tabs'), lit('dashboard'), lit('wizard-flow'), lit('single')), theme: STRING, overrides: mapOf(STRING, SEXPR) }, ['layout', 'theme', 'overrides']), description: 'The app name, an optional layout strategy and theme (empty = none), and the caller\'s overrides: "<Trait>.<knob>" sets that composed trait\'s knob default, "grants" adds to the app\'s OS grants' },
      EMIT_OPTIONS,
    ],
    example: '["program/compose", "@entity.programs", { "appName": "Shop" }, { "emit": { "success": "COMPOSED", "failure": "COMPOSE_FAILED" } }]',
  },
};

export function getProgramOperators(): string[] {
  return Object.keys(PROGRAM_OPERATORS);
}
