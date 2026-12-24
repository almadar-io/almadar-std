/**
 * Standard Library Types
 *
 * Common types and interfaces for the Orbital Standard Library.
 * Extends the core operator system with std-prefixed modules.
 *
 * @packageDocumentation
 */

// ============================================================================
// Base Operator Types (self-contained, no external dependencies)
// ============================================================================

/**
 * Operator categories for the core expression language.
 */
export const OPERATOR_CATEGORIES = [
  'arithmetic',
  'comparison',
  'logic',
  'control',
  'effect',
  'collection',
  'std-math',
  'std-str',
  'std-array',
  'std-object',
  'std-validate',
  'std-json',
  'std-csv',
  'std-time',
  'std-format',
  'std-entity',
  'std-i18n',
  'std-prob',
  'std-os',
  'std-kv',
  'std-mem',
  'std-mem-read',
  'std-signal',
  'std-kernel',
  'std-kernel-read',
  'std-proc-read',
  'std-sched-read',
  'std-clock-read',
  'std-ffi',
  'std-gpu',
  'std-browser',
  'std-composition',
  'std-vec',
  'std-geo',
  'std-grid',
  'std-anim',
  'std-ease',
  'std-color',
  'std-noise',
  'std-path',
  // Substrate categories (Almadar_Rabit_LOLO_Plan.md Phase 3)
  'std-llm',
  'std-workspace',
  'std-session',
  'std-audio',
  'std-auth',
  'std-behavior',
  'std-behavior-value',
  'std-program',
  'std-codec',
] as const;

export type OperatorCategory = (typeof OPERATOR_CATEGORIES)[number];

/**
 * Base metadata for an operator.
 */
/**
 * Value provenance of an operator's result: which of the call's own values the result carries. The result TYPE
 * is the signature's (`returnType`, built from the type variables of `params`); provenance is a separate fact
 * the validator's one generic value-source walk (`orbital-core` `SExpression::value_leaves`) reads to trace which
 * leaf values an expression can yield — e.g. which events a render-bound `itemActions` list can fire.
 *
 * - `'option-branch<N,key>'` — a literal boolean option selects the declared return union's false/true branch; dynamic options retain the union.
 * - `'branch-union'` — every argument after the condition (`if`).
 * - `'lambda-result'` — the body of the lambda argument (`array/map`).
 * - `'identity-of-arg<N>'` — the result IS arg N, narrowed or reordered (`array/filter`, `array/slice`,
 *   `array/sort`, `array/take`, `array/unique`, …; `let` is `identity-of-arg<1>`, its body).
 * - `'union-of-args'` — the result carries values drawn from EVERY arg (`array/concat`).
 *   `'union-of-args<i,j>'` restricts that to the listed arg indices: arg 0 is the list, the other listed index is
 *   the single element the operator adds (`array/append`/`array/prepend` are `<0,1>`, `array/insert` is `<0,2>`).
 * - `'last-of-args'` — the result is the last arg's value (`do`).
 * - `'integer-closed'` — an integer when every argument is an integer (a literal without a fraction counts), else the declared number (`+`, `-`, `*`, `%`, `math/min`).
 * - `'integer-result'` — an integer when called with one argument (`math/floor`; `math/round` without decimals).
 * - `'tuple-element'` — a tuple's element at a literal index (`array/nth`).
 * - `'applied-operator<N,M>'` — the result is the operator named by the literal string at arg N applied to the elements of the list literal at arg M (`kernel/apply`); undetermined when the name is not a literal.
 *
 * An operator whose result elements are NOT provably drawn from its inputs (`array/range`, `array/zip`,
 * `array/groupBy`, `array/partition`, `array/flatten`) declares nothing and the walk treats it as opaque.
 */
export type ReturnSemantics =
  | `option-branch<${number},${string}>`
  | 'branch-union'
  | 'lambda-result'
  | 'identity-of-arg<0>'
  | 'identity-of-arg<1>'
  | 'union-of-args'
  | 'coalesce'
  | 'union-of-args<0,1>'
  | 'union-of-args<0,2>'
  | 'last-of-args'
  | 'integer-closed'
  | 'integer-result'
  | 'tuple-element'
  | 'applied-operator<0,1>';

/** Where an effect executes: a client host delegates `server` effects, a server ships `client` effects back, `any` runs wherever it is dispatched. */
export type RunsOn = 'client' | 'server' | 'any';

/** What an operator raises on rather than answering null (see {@link OperatorMeta.rejects}). */
export interface RejectsMeta {
  unlessNonNegative?: number[];
}

/** How a failable operator fails (see {@link OperatorMeta.failable}). */
export interface FailableMeta {
  unlessLiteral?: number[];
  /** Argument positions whose value of the named type cannot make the call fail (an `instant` at `time/format`'s timestamp). */
  unlessTyped?: { arg: number; type: OperatorTypeRef }[];
  /** Argument positions where a value proved nonzero / at least zero / above zero cannot make the call fail. */
  unlessNonZero?: number[];
  unlessNonNegative?: number[];
  unlessPositive?: number[];
  /** Argument positions whose type name is a nominal type: the conversion is checked at validate, so the call cannot fail (`as` to CallKey). */
  unlessNominal?: number[];
  /** Argument positions whose value, typed non-optional, cannot make the call fail (`tree/fold` of a present value). */
  unlessPresent?: number[];
  /** Argument positions whose value, proved an object (a Map, a closed struct, a row or an object literal), cannot make the call fail (object/set of an object). */
  unlessObject?: number[];
}

/** What the sign of a numeric result is: always at least zero, or derived from the arguments' signs. */
export type ResultSign = 'nonNegative' | 'sum' | 'product' | 'max' | 'min';

/** A result chosen by the literal value of one key of the call's `options` parameter. */
export interface ResultByOptionMeta {
  option: string;
  results: Record<string, OperatorTypeRef>;
}

/** The shape the validator holds a host-effect call to: arity from the operator, options closed to the keys the options parameter declares (and `emit` closed to the keys its type declares). */
export interface ClosedCallMeta {
  /** The first parameter is a request object: a literal one carries only its declared fields, every one not listed in `optional` present. */
  request?: boolean;
  /** An integer literal at `arg` lies in min..max. */
  intRange?: { arg: number; min: number; max: number };
  /** The request key `key` is a literal word, and each word lists the request keys that call must carry on top of the shape's required ones. */
  requestKeysByLiteral?: { key: string; required: Record<string, string[]> };
}

/** One thing an `os/` or `kv/` call needs from the program's grants; the numbers are 0-indexed argument positions. */
export type OsGrantNeed =
  /** A path at `path`: `access` on it. An anchored path (`{ anchor, path }`) may stand there. */
  | { kind: 'fs'; access: 'read' | 'write' | 'create' | 'remove' | 'meta'; path: number }
  /** A glob pattern at `glob`: read on the tree its literal directory prefix reaches. */
  | { kind: 'fs-glob'; glob: number }
  /** A path at `path` opened with the flags at `flags`: the flags decide read, write and create. */
  | { kind: 'fs-open'; path: number; flags: number }
  /** A command at `command`; `options` is the argument whose `cwd`, `env` and `stdio` entries add fs, env and stdio needs. */
  | { kind: 'exec'; command: number; options: number }
  | { kind: 'env'; name: number }
  | { kind: 'stdio'; access: 'in' | 'out' | 'err' }
  /** A host at `host` and a port at `port` (absent: port 0, any), covered by a net grant of one of the `access` kinds. */
  | { kind: 'net'; access: ('tcp' | 'udp' | 'listen')[]; host: number; port?: number }
  | { kind: 'sys'; access: 'cpu' | 'memory' | 'disk' | 'network' | 'power-state' | 'identity' | 'processes' | 'process-signal' }
  /** A signal sent to the process id at `pid`. The program's own process needs `sys: [self-signal]` (EXEC-CONC-6); a spawned child needs no grant. Never a requirement: the grant analysis counts `sys self-signal` possibly used by any call whose `pid` is not a literal number. */
  | { kind: 'self-signal'; pid: number }
  | { kind: 'desktop'; access: 'notify' | 'speak' | 'brightness' | 'volume' | 'power' }
  /** A store name at `store`. */
  | { kind: 'kv'; access: 'read' | 'write'; store: number }
  | { kind: 'mmio'; access: 'read' | 'write'; base: number; offset: number; width: number }
  | { kind: 'irq'; access: 'wait' | 'ack'; line: number }
  /** An arena grant: `create` needs the capacity argument (at `capacity`) within the granted maxBytes; `free` needs a target listing free; `commands` is the argument index of a command list whose literal entries derive the requirements (`arena-new` create, `arena-drop` free, an atomic entry atomic). */
  | { kind: 'mem'; access: 'create' | 'free' | 'atomic'; capacity?: number; arenaKind?: number; commands?: number }
  /** A kernel grant: `call` needs the operator name argument (at `operator`) covered by an `apply:<pattern>` target; `reorder` the `queue` target; `read` the `introspect` target; `spawn` and `step` the `guest` target; `commands` is the argument index of a command list whose literal entries derive the requirement (kernel/submit). */
  /** A proc grant: `read` needs the `introspect` target, `create` and `drop` the `lifecycle` target, the other kinds the `mailbox` target; `commands` is the argument index of a command list whose literal entries derive the requirements (proc/submit). */
  | { kind: 'proc'; access: 'read' | 'create' | 'drop' | 'post' | 'take' | 'hold' | 'release' | 'monitor'; commands?: number }
  /** A sched grant: `read` needs the `introspect` target, the other kinds the `queue` target; `commands` is the argument index of a command list whose literal entries derive the requirements (sched/submit). */
  | { kind: 'sched'; access: 'read' | 'push' | 'take' | 'steal' | 'park' | 'unpark'; commands?: number }
  /** A clock grant: `read` needs the `introspect` target, `arm` and `cancel` the `deadline` target; `commands` is the argument index of a command list whose literal entries derive the requirements (clock/submit). */
  | { kind: 'clock'; access: 'read' | 'arm' | 'cancel'; commands?: number }
  | { kind: 'kernel'; access: 'call' | 'reorder' | 'read' | 'spawn' | 'step'; operator?: number; commands?: number }
  /** An ffi grant: the library (argument index) and symbol (argument index) must be a granted `ffi` pair. */
  | { kind: 'ffi'; library: number; symbol: number }
  /** A gpu grant: the access kind the call needs on a granted `gpu` device; `commands` is the argument index of a command list whose literal entries derive the requirement. */
  | { kind: 'gpu'; access: 'open' | 'compute' | 'render' | 'readback'; commands?: number };

/** A family of effects only one kind of host holds: `on-device` = the browser's on-device model, `tab` = the browser's tabs. */
export type EffectFamily = 'on-device' | 'tab';

/** A host outside the runtime that executes an effect. */
export type EffectHost = 'program' | 'os' | 'kv' | 'kernel' | 'substrate';

export interface OperatorMeta {
  /** Operator category */
  category: OperatorCategory;
  /** Minimum number of arguments */
  minArity: number;
  /** Maximum number of arguments (null = unlimited) */
  maxArity: number | null;
  /** Human-readable description */
  description: string;
  /** Whether this operator has side effects (only valid in effect context) */
  hasSideEffects: boolean;
  /** The result type: a concrete type, or one built from the signature's type variables */
  returnType: OperatorTypeRef;
  /**
   * For operators whose actual return type is determined at the call site
   * (input-dependent), tag with the appropriate semantics so the L2
   * validator can derive the concrete type from argument expressions.
   * Omitted when `returnType` is the fixed truth (most operators).
   * See {@link ReturnSemantics} for the catalog and gap #24 in the std
   * verification doc.
   */
  returnSemantics?: ReturnSemantics;
  /**
   * The operator can fail on a well-typed value; it answers null then, never raising, so its result is optional
   * (`T?`) and the program handles the missing value (owner ruling 2026-10-25). `unlessLiteral` lists the argument
   * positions whose bad value is the only way to fail: with a literal at every one the result is not optional.
   */
  failable?: FailableMeta;
  /** Argument positions the kernel raises on unless the value is shown to be a whole number from 0 (`array/nth`'s index): a call is refused otherwise. */
  rejects?: RejectsMeta;
  /** The sign of the result, which the checker uses to prove a divisor nonzero or a root's argument non-negative. */
  sign?: ResultSign;
  /** The event names the bus never delivers, so a control or emit naming one fires nothing (on `emit`). */
  busExcluded?: string[];
  /** The event names the kernel itself emits and the bus delivers (on `emit`): a listen on one is produced, never orphaned. */
  kernelProduced?: string[];
  /** A result selected by a literal option: `returnType` answers when the call states none, and each listed value of `option` (a key of the call's `options` parameter) answers its own type (on `program/step`). */
  resultByOption?: ResultByOptionMeta;
  /** The options that name a dispatch's target; a request naming none of them is addressed at the calling trait (on `program/dispatch`). */
  targetOptions?: string[];
  /** What the call needs from the program's grants, one entry per need; `[]` for a call on a handle, whose grant was checked where the handle was made. Set on every `os/` and `kv/` operator. */
  grant?: OsGrantNeed[];
  /** Set on the host effects (`random-bytes`, `access-check`, `credential-*`): the call's shape is closed. */
  closedCall?: ClosedCallMeta;
  /** The default port of each URL scheme the operator requests under (on `browser/beacon`). */
  defaultPorts?: Record<string, number>;
  /** The `emit: { … }` keys the operator accepts, in the order the validator reports them. */
  emitKeys?: string[];
  /** Set on the effects only one kind of host holds; one of those in a `[background]` tick runs on the server. */
  family?: EffectFamily;
  /** Execution site of an effect operator; set on every `hasSideEffects` operator, absent on pure ones. */
  runsOn?: RunsOn;
  /** A `runsOn: client` effect a server kernel ships to the client to carry out instead of running it (`render-ui`, `navigate`, `navigate-back`); every other client effect has no one to run it in a server-run trait. Twin of orbital-core `FORWARDED_TO_CLIENT`. */
  forwardedToClient?: boolean;
  /** A success of this host ask ends the credential the host held: the client kernel forgets the viewer it kept. */
  endsHostCredential?: boolean;
  /** The host that executes this effect: `program` = the shared program host (`@almadar/runtime` `host/program` `runProgramEffect`), on both execution paths. `os` = the `os/` family, executed by the OS host under a declared grant. `substrate` = the substrate services (llm, memory, trace, session, workspace), answered by the substrate and lowered as Custom effects. Absent for effects the runtime executes itself. */
  host?: EffectHost;
}

// ============================================================================
// Standard Library Categories
// ============================================================================

/**
 * Standard library module names.
 * Each module provides a set of operators prefixed with the module name.
 * E.g., 'math' provides 'math/abs', 'math/clamp', etc.
 */
export const STD_MODULES = [
  'core',
  'math',
  'str',
  'array',
  'object',
  'json',
  'csv',
  'time',
  'validate',
  'format',
  'entity',
  'i18n',
  'prob',
  'os',
  'kv',
  'mem',
  'signal',
  'kernel',
  'proc',
  'sched',
  'clock',
  'ffi',
  'gpu',
  'browser',
  'composition',
  'vec',
  'geo',
  'grid',
  'anim',
  'ease',
  'color',
  'noise',
  'path',
  // Substrate modules (Almadar_Rabit_LOLO_Plan.md Phase 3)
  'llm',
  'workspace',
  'session',
  'audio',
  'auth',
  'behavior',
  'program',
  'bytes',
  'bit',
  'base64',
  'hash',
  'hmac',
  'credential',
  'rsa',
  'ecdsa',
  'ed25519',
  'rsa-pss',
  'jws',
  'ecdh',
  'aes-gcm',
  'gzip',
  'tar',
  'brotli',
  'xml',
  'yaml',
] as const;

export type StdModule = (typeof STD_MODULES)[number];

/**
 * Standard library operator categories.
 * These extend the core categories for more granular classification.
 */
export const STD_OPERATOR_CATEGORIES = [
  'std-math',
  'std-str',
  'std-array',
  'std-object',
  'std-json',
  'std-csv',
  'std-time',
  'std-validate',
  'std-format',
  'std-entity',
  'std-i18n',
  'std-prob',
  'std-os',
  'std-kv',
  'std-mem',
  'std-mem-read',
  'std-signal',
  'std-kernel',
  'std-kernel-read',
  'std-proc-read',
  'std-sched-read',
  'std-clock-read',
  'std-ffi',
  'std-gpu',
  'std-browser',
  'std-composition',
  'std-vec',
  'std-geo',
  'std-grid',
  'std-anim',
  'std-ease',
  'std-color',
  'std-noise',
  'std-path',
  // Substrate categories (Almadar_Rabit_LOLO_Plan.md Phase 3)
  'std-llm',
  'std-workspace',
  'std-session',
  'std-audio',
  'std-auth',
  'std-behavior',
  'std-behavior-value',
  'std-program',
  'std-codec',
] as const;

export type StdOperatorCategory = (typeof STD_OPERATOR_CATEGORIES)[number];

// ============================================================================
// Extended Operator Metadata
// ============================================================================

/**
 * The type language of an operator signature (`params[].type`, `returnType`, `effect.produces`).
 *
 * There are NO generic types: `any`, `unknown`, `json`, a bare `object` and a bare `array` do not exist.
 * Polymorphism is by TYPE VARIABLES, bound per call and resolved to one concrete type by the checker:
 *
 *   array/first   : [T] -> T
 *   array/append  : [T], T -> [T]
 *   =             : T, T -> boolean
 *   if            : boolean, T, T -> T
 *   array/map     : [T], (T) -> U -> [U]
 *   array/reduce  : [T], A, (A, T) -> A -> A
 *   object/get    : R, key-of R -> field-of R
 *   json/parse    : string, Shape -> Shape
 *
 * A type variable is written only in an operator signature, never in a `.lolo` program.
 *
 * A plain string names a concrete type (`'number'`, `'string'`, `'boolean'`, `'void'`, a std struct such as
 * `'tensor'`). A rest parameter (`...name`) declares the type of EACH further argument.
 */
export type OperatorTypeRef =
  | string
  | { kind: 'union'; of: OperatorTypeRef[] }
  | { kind: 'literal'; value: string | number | boolean | null }
  | { kind: 'array'; of: OperatorTypeRef }
  | { kind: 'tuple'; items: OperatorTypeRef[] }
  | { kind: 'map'; key: OperatorTypeRef; value: OperatorTypeRef }
  | { kind: 'object'; fields: Record<string, OperatorTypeRef>; open?: boolean; optional?: string[] }
  | { kind: 'entity'; collection?: string }
  | { kind: 'entityRef' }
  | { kind: 'eventKey'; scope?: 'internal' | 'external' }
  | { kind: 'uiSlot' }
  | { kind: 'patternType' }
  | { kind: 'binding'; shape?: OperatorTypeRef }
  /** An unevaluated expression; `of` is the type its value has once evaluated. */
  | { kind: 'sexpr'; of?: OperatorTypeRef }
  /** A type variable. `bound` restricts what it may bind to; `each` binds it afresh at every argument it covers (a rest parameter). */
  | { kind: 'var'; name: string; bound?: OperatorTypeRef; each?: boolean }
  /** The constraint "a record": a struct, a `Map K V` or an entity row. Only valid as a variable `bound`. */
  | { kind: 'record' }
  /** A function type: a lambda parameter `(T) -> U`, or the value of `fn`. */
  | { kind: 'fn'; params: OperatorTypeRef[]; returns: OperatorTypeRef; exact?: boolean }
  /** An argument naming a field of record variable `of` (a dot path through nested records). */
  /** `value`: the type every field the key names must have (`array/groupBy`'s key is text). */
  | { kind: 'keyOf'; of: string; value?: OperatorTypeRef }
  /** The type of the field of record variable `of` that the call's `keyOf` argument names. */
  | { kind: 'fieldOf'; of: string }
  /** The record `of` restricted to the fields named by the call's `[keyOf]` argument. */
  | { kind: 'pickOf'; of: string }
  /** The record `of` without the fields named by the call's `[keyOf]` argument. */
  | { kind: 'omitOf'; of: string }
  /** The record whose fields are those of every binding of the `each` variable `of`, later bindings winning. */
  | { kind: 'mergeOf'; of: string }
  /** The declared target shape of the call: an argument naming a type, which is also the result type. */
  | { kind: 'shape' }
  /** A structural fold's childResults over the record `of` (the call's shape): every field of `of` declared the shape, a list of it or a map of it, with the shape replaced by `result`. */
  | { kind: 'childrenOf'; of: string; result: string };

/** The failure answers an effect's `emit.failure` can carry; each names one shape in the kernel's emit contract. */
export type OperatorFailureName =
  | 'os'
  | 'tab'
  | 'model'
  | 'host'
  | 'host-keyed'
  | 'identity'
  | 'kind'
  | 'camera'
  | 'credential-admin'
  | 'persist'
  | 'fetch'
  | 'substrate';

/**
 * Effect-specific metadata (Schema v2).
 * Populated only when `hasSideEffects: true`. Describes what the effect
 * produces back onto the runtime bus or state tree so consumers (Rust
 * validator, LLM skill gen, verify) can trace downstream reactions.
 */
export interface OperatorEffectMeta {
  kind:
    | 'emit'
    | 'persist'
    | 'fetch'
    | 'render-ui'
    | 'navigate'
    | 'navigate-back'
    | 'notify'
    | 'spawn'
    | 'despawn'
    | 'set'
    | 'call-service'
    | 'cancel-call'
    | 'random-bytes'
    | 'credential-status'
    | 'credential-forget'
    | 'credential-connect'
    | 'access-check'
    | 'credential-list'
    | 'credential-set'
    | 'credential-remove'
    | 'credential-test'
    | 'credential-mode'
    | 'credential-rotate'
    | 'log'
    | 'custom';
  /** What the effect puts onto the bus / state when it resolves. */
  produces?: OperatorTypeRef;
  /** What each event of a stream puts onto the bus (`emit.onMessage`). */
  events?: OperatorTypeRef;
  /** What the effect puts onto the bus when called with no `onMessage` route, where that differs from `produces`. */
  unrouted?: OperatorTypeRef;
  /** Its one answer may be cancelled: `emit.cancelled` fires with `{}` (the person dismissed the camera). Only a client op that declares it may take `emit.cancelled`. */
  cancelled?: boolean;
  /** The answer the effect puts onto the bus when it fails (`emit.failure`), by the name of its shape. */
  failure?: OperatorFailureName;
  /** Effect-specific config keys and their declared types. */
  config?: Record<string, OperatorTypeRef>;
}

/**
 * Extended operator metadata for std library operators.
 * Adds parameter descriptions and examples.
 */
/** How an operator is drawn in the AVL circuit notation (evaluation as signal flow). */
export const OPERATOR_VISUAL_FORMS = [
  'block', 'series', 'parallel', 'invert', 'branch', 'scope', 'template', 'conveyor', 'ladder', 'actuator',
] as const;

export type OperatorVisualForm = (typeof OPERATOR_VISUAL_FORMS)[number];

/** An operand that names a credential: `operand` is the index in the call form, the operator name at 0; with `whenKeyForm` it is one only when the literal at that other operand is `literal`. */
export interface CredentialSlotMeta {
  operand: number;
  whenKeyForm?: { operand: number; literal: string };
}

export interface StdOperatorMeta extends OperatorMeta {
  /** The std module this operator belongs to */
  module: StdModule;
  /** Parameter names and descriptions */
  params?: {
    name: string;
    type: OperatorTypeRef;
    description: string;
    optional?: boolean;
    defaultValue?: unknown;
  }[];
  /** The orb release each option first exists in, keyed `<param>/<key>[/<key>…]` (E1, `ORB_X_OPERATOR_OPTION_NEWER`). */
  optionSince?: Record<string, string>;
  /** Example usage */
  example?: string;
  exampleSource?: 'module';
  /** Whether this operator accepts a lambda expression argument */
  acceptsLambda?: boolean;
  /** Position of the lambda argument (0-indexed) */
  lambdaArgPosition?: number;
  /**
   * How the evaluator runs the operator (EXEC-EVAL-3b), on every operator the evaluator dispatches: `strict` when
   * every operand is evaluated, left to right, before it runs; `form` when it evaluates its operands itself (a
   * control form, a callback, a raw expression).
   */
  evaluation?: 'strict' | 'site' | 'form';
  /** The operands a `site` operator evaluates on demand, by position: each reaches it as a callable. */
  lazyOperands?: number[];
  /**
   * The answer follows from the operands alone (EXEC-PERF-2): no clock, entropy, locale, memory, host or kernel
   * state is read. Stronger than `hasSideEffects: false`, which `time/now` and `math/random` also carry.
   */
  pure?: true;
  /** The answer also follows from the viewer's locale and the program's message catalogs (the `i18n/*` readers). */
  readsLocale?: true;
  /** Two evaluations inside one dispatch can differ: the operator draws entropy (the `prob/*` stream, sealed-entropy random draws, signing that salts). `@now` and `time/*` read the dispatch's one stamp and do not. */
  drawsEntropy?: true;
  /**
   * Position of the argument naming the target entity (0-indexed), on a data
   * effect: the effect runs where that entity's rows live, so a `runsOn: server`
   * data effect on a client-resident entity runs on the client.
   */
  entityArgPosition?: number;
  /** The operands that take a credential the kernel resolves itself (EXEC-SECRET); pinned to the kernel's `CREDENTIAL_OPERATORS` by the `runs_on_drift` test. */
  credentialSlots?: CredentialSlotMeta[];
  /** The regex (shared dialect) a value must match: the one definition a `validate/<semantic type>` operator reads; owned by @almadar/core `SEMANTIC_STRING_PATTERNS`. */
  pattern?: string;
  /** Compile-time operator (resolved during .lolo lowering, not at runtime) */
  compileTime?: boolean;
  /** Schema v2: structured metadata for effect operators */
  effect?: OperatorEffectMeta;
  /** Circuit form, declared only where it is not derivable (lambda → conveyor, side effect → actuator, else block). */
  /** How readers draw the operator: its AVL form, and `infix` when it reads between its operands (`a = b`). */
  visual?: {
    form: OperatorVisualForm;
    infix?: boolean;
    /** The operator's glyph as one SVG path in a unit box (-1..1, y down), drawn wherever the operator is shown as a mark (AVL effect chips, the Rasm machine). */
    glyph?: string;
  };
}

/**
 * Type guard to check if an operator category is a std category.
 */
export function isStdCategory(category: string): category is StdOperatorCategory {
  return STD_OPERATOR_CATEGORIES.includes(category as StdOperatorCategory);
}

/**
 * Get the module name from a std operator name.
 * E.g., 'math/clamp' -> 'math'
 */
export function getModuleFromOperator(operator: string): StdModule | null {
  const parts = operator.split('/');
  if (parts.length !== 2) return null;
  const module = parts[0];
  return STD_MODULES.includes(module as StdModule) ? (module as StdModule) : null;
}

/**
 * Get the function name from a std operator.
 * E.g., 'math/clamp' -> 'clamp'
 */
export function getFunctionFromOperator(operator: string): string | null {
  const parts = operator.split('/');
  return parts.length === 2 ? parts[1] : null;
}

/**
 * Check if an operator name is a std library operator.
 * Std library operators are prefixed with their module name (e.g., 'math/', 'str/').
 */
export function isStdOperator(operator: string): boolean {
  return getModuleFromOperator(operator) !== null;
}

/**
 * Create a std operator name from module and function name.
 * E.g., ('math', 'clamp') -> 'math/clamp'
 */
export function makeStdOperator(module: StdModule, fn: string): string {
  return `${module}/${fn}`;
}
