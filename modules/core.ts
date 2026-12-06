/**
 * Core Module - Language Primitives
 *
 * The 28 unnamespaced S-expression operators that form the .orb language core:
 * arithmetic primitives, comparison, logic, control flow, and effects.
 *
 * These operators existed in the retired `@almadar/operators` package prior to
 * its merge into `@almadar/std`. They live here alongside the library modules
 * (math, str, array, etc.) so the whole operator surface has one home.
 *
 * Effect operators declare rich Schema v2 params and effect metadata so
 * validators, LLM prompt generators, and the Rust compiler can reason about
 * shapes (literal unions for persist actions, UISlot for render-ui, event keys
 * for emit) instead of relying on string heuristics.
 *
 * @packageDocumentation
 */

import type { OperatorTypeRef, StdOperatorMeta } from '../types.js';
import { BOOLEAN, each, SHAPE, STRING, SEXPR, bindingOf, fn, lit, list, mapOf, nullable, openShape, rec, sexprOf, shape, tv, union } from '../signature.js';

// ============================================================================
// Shared type refs
// ============================================================================

const NUMBER: OperatorTypeRef = 'number';
const ORDERED: OperatorTypeRef = tv('T', union(NUMBER, STRING));
const BINDING: OperatorTypeRef = { kind: 'binding' };
const ENTITY_REF: OperatorTypeRef = { kind: 'entityRef' };
const EVENT_KEY: OperatorTypeRef = { kind: 'eventKey' };
const UI_SLOT: OperatorTypeRef = { kind: 'uiSlot' };
const PATTERN_TYPE: OperatorTypeRef = { kind: 'patternType' };

const KEYED_CALL_ENVELOPE: OperatorTypeRef = openShape({
  key: STRING,
  emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY, cancelled: EVENT_KEY, onMessage: EVENT_KEY }),
});

const HOST_CALL_ENVELOPE: OperatorTypeRef = openShape({
  emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY }),
});

const OAUTH_PROVIDER: OperatorTypeRef = union(lit('google'), lit('github'), lit('auth0'));

const OAUTH_CLIENT: OperatorTypeRef = openShape({
  tag: OAUTH_PROVIDER,
  mode: union(lit('real'), lit('mock')),
  issuer: STRING,
  endpoints: openShape({ authorization: STRING, token: STRING, revocation: STRING, userinfo: STRING }),
  clientId: STRING,
  clientSecret: STRING,
  clientAuth: union(lit('basic'), lit('post'), lit('none')),
});

const OAUTH_CONNECTION: OperatorTypeRef = shape({
  provider: OAUTH_PROVIDER,
  connected: BOOLEAN,
  account: STRING,
  avatarUrl: STRING,
  scope: list(STRING),
  connectedAt: STRING,
});

const PERSIST_ACTION: OperatorTypeRef = {
  kind: 'union',
  of: [
    { kind: 'literal', value: 'create' },
    { kind: 'literal', value: 'upsert' },
    { kind: 'literal', value: 'update' },
    { kind: 'literal', value: 'delete' },
    { kind: 'literal', value: 'clear' },
    { kind: 'literal', value: 'batch' },
  ],
};

const SET_OPERATION: OperatorTypeRef = {
  kind: 'union',
  of: [
    { kind: 'literal', value: 'increment' },
    { kind: 'literal', value: 'decrement' },
    { kind: 'literal', value: 'multiply' },
    { kind: 'literal', value: 'append' },
    { kind: 'literal', value: 'remove' },
  ],
};

const NOTIFY_CHANNEL: OperatorTypeRef = {
  kind: 'union',
  of: [
    { kind: 'literal', value: 'email' },
    { kind: 'literal', value: 'push' },
    { kind: 'literal', value: 'sms' },
    { kind: 'literal', value: 'in-app' },
  ],
};

// ============================================================================
// Core operators
// ============================================================================

export const CORE_OPERATORS: Record<string, StdOperatorMeta> = {
  // --- arithmetic primitives --------------------------------------------------

  '+': {
    module: 'core',
    category: 'arithmetic',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: null,
    description: 'Add numbers',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    sign: 'sum',
    returnType: 'number',
    returnSemantics: 'integer-closed',
    params: [{ name: '...nums', type: NUMBER, description: 'Numbers to sum' }],
    example: '["+", 1, 2, 3] // => 6',
  },
  '-': {
    module: 'core',
    category: 'arithmetic',
    pure: true,
    evaluation: 'strict',
    minArity: 1,
    maxArity: 2,
    description: 'Subtract or negate',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'number',
    returnSemantics: 'integer-closed',
    params: [
      { name: 'a', type: NUMBER, description: 'Left operand or value to negate' },
      { name: 'b', type: NUMBER, description: 'Right operand', optional: true },
    ],
    example: '["-", 5, 2] // => 3; ["-", 5] // => -5',
  },
  '*': {
    module: 'core',
    category: 'arithmetic',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: null,
    description: 'Multiply numbers',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    sign: 'product',
    returnType: 'number',
    returnSemantics: 'integer-closed',
    params: [{ name: '...nums', type: NUMBER, description: 'Numbers to multiply' }],
    example: '["*", 2, 3, 4] // => 24',
  },
  '/': {
    module: 'core',
    category: 'arithmetic',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Divide numbers',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    failable: { unlessNonZero: [1] },
    returnType: nullable('number'),
    params: [
      { name: 'a', type: NUMBER, description: 'Numerator' },
      { name: 'b', type: NUMBER, description: 'Denominator' },
    ],
    example: '["/", 10, 2] // => 5',
  },
  '%': {
    module: 'core',
    category: 'arithmetic',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Modulo (remainder)',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    failable: { unlessNonZero: [1] },
    returnType: nullable('number'),
    returnSemantics: 'integer-closed',
    params: [
      { name: 'a', type: NUMBER, description: 'Dividend' },
      { name: 'b', type: NUMBER, description: 'Divisor' },
    ],
    example: '["%", 10, 3] // => 1',
  },

  // --- comparison -------------------------------------------------------------

  '=': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Equal to',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: tv('T'), description: 'Left operand' },
      { name: 'b', type: tv('T'), description: 'Right operand' },
    ],
    example: '["=", "active", "active"]',
  },
  '==': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Equal to (canonical .lolo spelling)',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: tv('T'), description: 'Left operand' },
      { name: 'b', type: tv('T'), description: 'Right operand' },
    ],
    example: '["==", "active", "active"]',
  },
  '!=': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Not equal to',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: tv('T'), description: 'Left operand' },
      { name: 'b', type: tv('T'), description: 'Right operand' },
    ],
    example: '["!=", 1, null]',
  },
  '<': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Less than',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: ORDERED, description: 'Left operand' },
      { name: 'b', type: ORDERED, description: 'Right operand' },
    ],
    example: '["<", 5, 10]',
  },
  '>': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Greater than',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: ORDERED, description: 'Left operand' },
      { name: 'b', type: ORDERED, description: 'Right operand' },
    ],
    example: '[">", 10, 0]',
  },
  '<=': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Less than or equal',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: ORDERED, description: 'Left operand' },
      { name: 'b', type: ORDERED, description: 'Right operand' },
    ],
    example: '["<=", 100, 100]',
  },
  '>=': {
    module: 'core',
    category: 'comparison',
    pure: true,
    evaluation: 'strict',
    minArity: 2,
    maxArity: 2,
    description: 'Greater than or equal',
    hasSideEffects: false,
    visual: { form: 'block', infix: true },
    returnType: 'boolean',
    params: [
      { name: 'a', type: ORDERED, description: 'Left operand' },
      { name: 'b', type: ORDERED, description: 'Right operand' },
    ],
    example: '[">=", 18, 18]',
  },

  // --- logic ------------------------------------------------------------------

  and: {
    visual: { form: 'series' },
    module: 'core',
    category: 'logic',
    pure: true,
    evaluation: 'form',
    minArity: 2,
    maxArity: null,
    description: 'Logical AND of booleans; short-circuits on the first false',
    hasSideEffects: false,
    returnType: BOOLEAN,
    params: [{ name: '...operands', type: BOOLEAN, description: 'Boolean operands' }],
    example: '["and", ["=", "active", "active"], [">", 5, 0]]',
  },
  or: {
    visual: { form: 'parallel' },
    module: 'core',
    category: 'logic',
    pure: true,
    evaluation: 'form',
    minArity: 2,
    maxArity: null,
    description: 'Logical OR of booleans; short-circuits on the first true',
    hasSideEffects: false,
    returnType: BOOLEAN,
    params: [{ name: '...operands', type: BOOLEAN, description: 'Boolean operands' }],
    example: '["or", ["=", "admin", "user"], ["=", "admin", "owner"]]',
  },
  default: {
    module: 'core',
    category: 'logic',
    pure: true,
    evaluation: 'form',
    minArity: 2,
    maxArity: 2,
    description: 'The value, or the fallback (evaluated only then) when the value is null',
    hasSideEffects: false,
    returnType: tv('T'),
    returnSemantics: 'coalesce',
    params: [
      { name: 'value', type: tv('T'), description: 'The value, possibly null' },
      { name: 'fallback', type: tv('T'), description: 'The value when the first is null' },
    ],
    example: '["default", null, "N/A"] // => "N/A"',
  },
  not: {
    visual: { form: 'invert' },
    module: 'core',
    category: 'logic',
    pure: true,
    evaluation: 'strict',
    minArity: 1,
    maxArity: 1,
    description: 'Logical NOT',
    hasSideEffects: false,
    returnType: 'boolean',
    params: [{ name: 'operand', type: BOOLEAN, description: 'The boolean to negate' }],
    example: '["not", false]',
  },
  if: {
    visual: { form: 'branch', glyph: 'M-1 0 L0 0 L0.8 -0.7 M0 0 L0.8 0.7' },
    module: 'core',
    category: 'logic',
    pure: true,
    evaluation: 'form',
    minArity: 3,
    maxArity: 3,
    description: 'Conditional expression (ternary). Both branches have the same type, which is the result type.',
    hasSideEffects: false,
    returnType: tv('T'),
    returnSemantics: 'branch-union',
    params: [
      { name: 'cond', type: BOOLEAN, description: 'Condition' },
      { name: 'then', type: tv('T'), description: 'Value or effect if true' },
      { name: 'else', type: tv('T'), description: 'Value or effect if false' },
    ],
    example: '["if", [">", 5, 0], "alive", "dead"]',
  },

  as: {
    module: 'core',
    category: 'logic',
    pure: true,
    evaluation: 'site',
    minArity: 2,
    maxArity: 2,
    description:
      'Explicit cast: the value, converted to the named type. To a nominal type it is legal only where the type relation allows the conversion with a cast (a string to CallKey); plain assignment never makes it. A CallKey is a string at rest, so the value is unchanged; an empty string is invalid. To a declared type it is a checked narrowing: the value when it is of that type, null when it is not (a union, a list of SExpr or an operator result read as the record it holds).',
    hasSideEffects: false,
    failable: { unlessNominal: [1] },
    returnType: nullable(SHAPE),
    params: [
      { name: 'value', type: tv('T'), description: 'The value to convert' },
      { name: 'type', type: SHAPE, description: 'The name of the type to convert to' },
    ],
    example: '["as", "search", "CallKey"] // => "search"',
  },

  // --- control ----------------------------------------------------------------

  let: {
    visual: { form: 'scope' },
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'form',
    minArity: 2,
    maxArity: 2,
    description: 'Bind local variables for a body expression',
    hasSideEffects: false,
    returnType: tv('T'),
    returnSemantics: 'identity-of-arg<1>',
    params: [
      {
        name: 'bindings',
        type: SEXPR,
        description: 'Array of [name, value] pairs',
      },
      { name: 'body', type: sexprOf(tv('T')), description: 'Expression or effect list using the bindings' },
    ],
    example: '["let", [["x", 10]], ["+", "x", 1]]',
  },
  do: {
    visual: { form: 'ladder' },
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'form',
    minArity: 1,
    maxArity: null,
    description: 'Sequential execution of multiple effects/expressions',
    hasSideEffects: false,
    returnType: tv('T'),
    returnSemantics: 'last-of-args',
    params: [{ name: '...exprs', type: sexprOf({kind:'var',name:'T',each:true}), description: 'Effects/expressions to run in order' }],
    example: '["do", ["set", "@entity.x", 0], ["set", "@entity.y", 0]]',
  },
  list: {
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'strict',
    minArity: 0,
    maxArity: null,
    description: 'Literal array constructor — evaluates each argument and returns them as an array. Lowering wraps a literal list bound for a literal-array slot in `list` so it is unambiguously data, never a call (disambiguates a list whose first element collides with an operator name, e.g. [path method …]).',
    hasSideEffects: false,
    returnType: list(each('T')),
    returnSemantics: 'union-of-args',
    params: [{ name: '...items', type: each('T'), description: 'Items to collect into a literal array' }],
    example: '["list", "path", "method", "status"] // => ["path", "method", "status"]',
  },
  when: {
    visual: { form: 'branch', glyph: 'M-1 0 L0 0 L0.8 -0.7' },
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'form',
    minArity: 2,
    maxArity: 2,
    description: 'Conditional effect without an else branch',
    hasSideEffects: false,
    returnType: 'void',
    params: [
      { name: 'cond', type: BOOLEAN, description: 'Guard expression' },
      { name: 'effect', type: SEXPR, description: 'Effect to run if cond is true' },
    ],
    example: '["when", [">", "@entity.health", 0], ["emit", "ALIVE"]]',
  },
  fn: {
    visual: { form: 'template' },
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'form',
    minArity: 2,
    maxArity: 2,
    description: 'Lambda expression (used for per-item renders and transforms)',
    hasSideEffects: false,
    returnType: fn([tv('T')], tv('U')),
    acceptsLambda: true,
    lambdaArgPosition: 1,
    params: [
      { name: 'paramName', type: bindingOf(tv('T')), description: 'Name of the parameter binding' },
      { name: 'body', type: sexprOf(tv('U')), description: 'Expression evaluated per invocation' },
    ],
    example: '["fn", "item", { "type": "typography", "content": "@item.title" }]',
  },

  quote: {
    visual: { form: 'template' },
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'site',
    minArity: 1,
    maxArity: 1,
    description: 'Holds an S-expression as data: nothing inside it is evaluated, and its bindings are not resolved (a guard or effect handed to a diagram)',
    hasSideEffects: false,
    returnType: 'sexpr',
    params: [
      { name: 'body', type: STRING, description: 'The quoted expression as canonical JSON text with every @ written as \\u0040 (the .lolo parser encodes `(quote x)`)' },
    ],
    example: '["quote", "[\\">\\",\\"\\\\\\\\u0040payload.amount\\",0]"]',
  },

  quasiquote: {
    visual: { form: 'template' },
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'site',
    minArity: 1,
    maxArity: null,
    description: 'A quoted template with live holes: the template is held as data like `quote`, and each `(unquote e)` inside it is replaced by the value of `e` (a program built from values the trait holds, for `program/eval`)',
    hasSideEffects: false,
    returnType: 'sexpr',
    params: [
      { name: 'body', type: STRING, description: 'The template as canonical JSON text with every @ written as \\u0040 and each hole i written as ["unquote", i] (the .lolo parser encodes `(quasiquote x)`)' },
      { name: 'holes', type: SEXPR, description: 'The unquoted expressions, in canonical order; hole i fills marker i' },
    ],
    example: '["quasiquote", "[\\"set\\",\\"\\\\\\\\u0040entity.a\\",[\\"unquote\\",0]]", "@payload.v"]',
  },

  unquote: {
    module: 'core',
    category: 'control',
    pure: true,
    evaluation: 'form',
    minArity: 1,
    maxArity: 1,
    description: 'A live hole inside `(quasiquote …)`: its expression is evaluated and spliced into the template. Legal only inside a quasiquote',
    hasSideEffects: false,
    returnType: tv('T'),
    params: [
      { name: 'expr', type: sexprOf(tv('T')), description: 'The expression whose value fills the hole' },
    ],
    example: '["quasiquote", "[\\"unquote\\",0]", "@entity.widget"]',
  },

  // --- effect -----------------------------------------------------------------

  set: {
    visual: { form: 'actuator', glyph: 'M-0.8 0.9 L-1 0.2 L0.3 -1.1 L1 -0.4 Z' },
    module: 'core',
    // emit key order: effect/set.rs:101
    emitKeys: ['success'],
    category: 'effect',
    minArity: 2,
    maxArity: 2,
    description: 'Set a binding to a value',
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'binding', type: bindingOf(tv('T')), description: 'Target binding (e.g. "@entity.field")' },
      { name: 'value', type: tv('T'), description: 'Value to assign (literal or expression)' },
    ],
    example: '["set", "@entity.health", 100]',
    effect: {
      kind: 'set',
      // success emit carries the written value, of the binding's type.
      produces: tv('T'),
      config: { operation: SET_OPERATION },
    },
  },
  emit: {
    visual: { form: 'actuator', glyph: 'M-1 0 L0.7 0 M0.1 -0.6 L0.8 0 L0.1 0.6' },
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Emit an event onto the bus',
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'event', type: EVENT_KEY, description: 'Event key' },
      { name: 'payload', type: ENTITY_REF, description: 'Optional payload', optional: true },
    ],
    example: '["emit", "PLAYER_DIED", { "playerId": "p1" }]',
    busExcluded: ['INIT', 'LOAD', '$MOUNT'],
    effect: {
      kind: 'emit',
      produces: {
        kind: 'object',
        fields: { event: EVENT_KEY, payload: ENTITY_REF },
        open: true,
      },
    },
  },
  persist: {
    visual: { form: 'actuator', glyph: 'M-0.8 -0.6 L-0.8 0.6 A0.8 0.35 0 0 0 0.8 0.6 L0.8 -0.6 A0.8 0.35 0 0 0 -0.8 -0.6 Z' },
    module: 'core',
    // emit key order: effect/persist.rs:214, :492
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 2,
    maxArity: 4,
    description: 'Create, upsert, update, delete, clear, or batch entity records. Optional trailing { emit: { success, failure } } options object attaches closed-circuit emit routing.',
    hasSideEffects: true,
    runsOn: 'server',
    entityArgPosition: 1,
    returnType: 'void',
    params: [
      { name: 'action', type: PERSIST_ACTION, description: 'Persist action' },
      { name: 'entity', type: { kind: 'entity' }, description: 'Target entity name' },
      { name: 'data', type: ENTITY_REF, description: 'Payload (create/upsert/update) or entity id (delete)', optional: true },
      {
        name: 'options',
        type: {
          kind: 'object',
          fields: {
            emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY }),
          },
          open: true,
        },
        description: 'Optional trailing options object carrying { emit: { success, failure } } closed-circuit routing',
        optional: true,
      },
    ],
    example: '["persist", "create", "Task", { "title": "Buy milk" }, { "emit": { "success": "TASK_CREATED" } }]',
    effect: {
      kind: 'persist',
      failure: 'persist',
      // Action-discriminated union. The compiler narrows at the call site
      // based on the action arg literal to pick the right branch when
      // checking the emit.success event's declared payload.
      //   create/upsert/update -> the resulting entity record
      //   delete/clear  -> { id, deleted }
      //   batch         -> summary of operations
      produces: {
        kind: 'union',
        of: [
          { kind: 'entity' },
          {
            kind: 'object',
            fields: { id: STRING, deleted: BOOLEAN },
            open: false,
          },
          {
            kind: 'object',
            fields: {
              operations: list(openShape({ action: STRING, entity: STRING })),
              completedCount: NUMBER,
              totalCount: NUMBER,
            },
            open: false,
          },
        ],
      },
    },
  },
  navigate: {
    visual: { form: 'actuator', glyph: 'M-0.4 -0.9 L0.5 0 L-0.4 0.9' },
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 3,
    description:
      'Navigate to a route: (navigate path payload? options?) — options carries { crumb } labelling the navigation-stack entry for the target page, and { replace: true } to rewrite the address bar in place without remounting the page (a path starting with "?" is the current path with that query)',
    hasSideEffects: true,
    runsOn: 'client',
    forwardedToClient: true,
    returnType: 'void',
    params: [
      { name: 'path', type: STRING, description: 'Route path (supports :param placeholders)' },
      {
        name: 'params',
        type: rec('P'),
        description: 'Optional route params',
        optional: true,
      },
      {
        name: 'options',
        type: openShape({ crumb: STRING, replace: BOOLEAN }),
        description: 'Optional navigation options: { crumb } labels the navigation-stack entry for the target page; { replace } (default false) rewrites the address bar in place and keeps the mounted page: no new INIT, no navigation-stack push',
        optional: true,
      },
    ],
    example: '["navigate", "/tasks/:id", { "id": "t1" }]',
    effect: { kind: 'navigate' },
  },
  'navigate-back': {
    module: 'core',
    category: 'effect',
    minArity: 0,
    maxArity: 0,
    description: 'Pop the orbital-scoped navigation stack and return to the previous entry',
    hasSideEffects: true,
    runsOn: 'client',
    forwardedToClient: true,
    returnType: 'void',
    effect: { kind: 'navigate-back' },
  },
  notify: {
    visual: { form: 'actuator', glyph: 'M0 -1 L0.9 0.6 L-0.9 0.6 Z' },
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Show a notification (in-app, email, push, sms)',
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'channel', type: NOTIFY_CHANNEL, description: 'Delivery channel' },
      { name: 'message', type: STRING, description: 'Message body', optional: true },
    ],
    example: '["notify", "in-app", "Task created successfully"]',
    effect: { kind: 'notify' },
  },
  log: {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Emit a structured log line at a level, info by default (compiled + runtime); `orb -v` shows info, `-vv` debug',
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'message', type: STRING, description: 'Log message' },
      { name: 'level', type: union(lit('debug'), lit('info'), lit('warn'), lit('error')), description: 'Level: "debug", "info" (default), "warn" or "error"', optional: true, defaultValue: 'info' },
    ],
    example: '["log", "Context below compact threshold", "debug"]',
    effect: { kind: 'log' },
  },
  spawn: {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Spawn a new entity instance (games)',
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'entity', type: { kind: 'entity' }, description: 'Entity name to spawn' },
      {
        name: 'initialState',
        type: rec('S'),
        description: 'Initial field values',
        optional: true,
      },
    ],
    example: '["spawn", "Bullet", { "x": 10, "y": 20 }]',
    effect: { kind: 'spawn' },
  },
  despawn: {
    module: 'core',
    category: 'effect',
    minArity: 0,
    maxArity: 1,
    description: 'Despawn an entity instance (games)',
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'entityId', type: STRING, description: 'Target entity id (defaults to @entity.id)', optional: true },
    ],
    example: '["despawn", "@entity.id"]',
    effect: { kind: 'despawn' },
  },
  fetch: {
    visual: { form: 'actuator', glyph: 'M1 0 L-0.7 0 M-0.1 -0.6 L-0.8 0 L-0.1 0.6' },
    module: 'core',
    // emit key order: effect/fetch.rs:94
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Fetch an entity (by id) or a collection (by filter) from persistence',
    hasSideEffects: true,
    runsOn: 'server',
    entityArgPosition: 0,
    returnType: 'void',
    params: [
      { name: 'entity', type: { kind: 'entity' }, description: 'Target entity name' },
      {
        name: 'options',
        type: {
          kind: 'object',
          fields: {
            id: STRING,
            filter: SEXPR,
            limit: NUMBER,
            offset: NUMBER,
            include: { kind: 'array', of: STRING },
            key: STRING,
            emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY }),
          },
          open: true,
        },
        description: 'Fetch options: id | filter | limit | offset | include | key | emit. key (a non-empty string expression) is echoed as key in the success and failure payloads; absent, the payloads carry no key',
        optional: true,
      },
    ],
    example: '["fetch", "Task", { "id": "t1", "emit": { "success": "TASK_LOADED" } }]',
    effect: {
      kind: 'fetch',
      failure: 'fetch',
      produces: {
        kind: 'object',
        fields: {
          data: {
            kind: 'union',
            of: [
              { kind: 'entity' },
              { kind: 'array', of: { kind: 'entity' } },
            ],
          },
          totalCount: 'number',
        },
        open: false,
      },
    },
  },
  'fetch-stream': {
    module: 'core',
    // emit key order: effect/fetch.rs:451
    emitKeys: ['onMessage', 'success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Stream an LLM or HTTP response, emitting on_message per chunk, success on completion, failure on error',
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'entity', type: { kind: 'entity' }, description: 'Target entity name' },
      {
        name: 'options',
        type: {
          kind: 'object',
          fields: {
            id: STRING,
            filter: SEXPR,
            emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY }),
          },
          open: true,
        },
        description: 'Stream options: id | filter | emit',
        optional: true,
      },
    ],
    example: '["fetch-stream", "Message", { "emit": { "on_message": "CHUNK_RECEIVED", "success": "STREAM_DONE", "failure": "STREAM_FAILED" } }]',
    effect: {
      kind: 'fetch-stream',
      produces: { kind: 'entity' },
    },
  },
  'send-server': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description: 'Send an orbital event to the server over WebSocket (client-side; chat/real-time trigger)',
    hasSideEffects: true,
    runsOn: 'client',
    returnType: 'void',
    params: [
      { name: 'event', type: EVENT_KEY, description: 'Target orbital event name on the server' },
      {
        name: 'payload',
        type: rec('P'),
        description: 'Event payload to forward to the server',
        optional: true,
      },
    ],
    example: '["send-server", "CHAT_MESSAGE", { "text": "hello" }]',
    effect: { kind: 'send-server' },
  },
  'call-service': {
    visual: { form: 'actuator', glyph: 'M-1 0 L-0.3 0 M0.3 0 L1 0 M-0.3 -0.7 L-0.3 0.7 M0.3 -0.7 L0.3 0.7' },
    module: 'core',
    // emit key order: effect/keyed_call.rs:15, call_service.rs:325
    emitKeys: ['success', 'failure', 'onMessage', 'cancelled'],
    category: 'effect',
    minArity: 2,
    maxArity: 4,
    description:
      'Invoke an external service action. Optional trailing { key, emit: { success, failure, cancelled } } options object attaches closed-circuit emit routing (V2 frame contract); key names the call for cancel-call.',
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'service', type: STRING, description: 'Service name (e.g. "llm", "stripe")' },
      { name: 'action', type: STRING, description: 'Service action (e.g. "generate", "charge")' },
      {
        name: 'params',
        type: rec('P'),
        description: 'Service-specific params',
        optional: true,
      },
      {
        name: 'options',
        type: KEYED_CALL_ENVELOPE,
        description:
          'Optional trailing options object. Set `{ emit: { success: "...", failure: "...", cancelled: "..." } }` to wire closed-circuit result routing (V2 frame), and `key` to name the call for `cancel-call`.',
        optional: true,
      },
    ],
    example: '["call-service", "my-service", "run", { "target": "https://example.com/hook", "event": "order.placed" }, { "emit": { "success": "Done", "failure": "Failed" } }]',
    effect: {
      kind: 'call-service',
      // TODO(entity-v2): narrow to the declared service return type once
      // per-service return shapes live on the orbital services block.
      // Today the emit.success payload is whatever the service adapter returns.
      produces: rec('R'),
    },
  },
  'cancel-call': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 1,
    description:
      'Abort the in-flight keyed call started with this key in the same running app: a call-service, a browser/prompt or a browser/embed; a no-op when none is in flight. A list of keys aborts each in turn. The cancelled call emits its declared emit.cancelled event with { key }, never success or failure, and a reply that arrives later is dropped.',
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [{ name: 'key', type: union(STRING, list(STRING)), description: 'The key the call declared in its options, or a list of keys' }],
    example: '["cancel-call", "@entity.id"]',
    effect: { kind: 'cancel-call' },
  },
  'random-bytes': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'Draw n bytes from the host CSPRNG (journaled, so a replay sees the same bytes). The success payload is { value }: the bytes as base64url without padding, for an OAuth state or a PKCE verifier. n is an integer from 1 to 1024. An optional key (a non-empty string expression) is echoed as key in the success and failure payloads, so a caller can carry its request context through the draw.',
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: { intRange: { arg: 0, min: 1, max: 1024 } },
    returnType: 'void',
    params: [
      { name: 'bytes', type: NUMBER, description: 'How many random bytes to draw (1 to 1024)' },
      {
        name: 'options',
        type: openShape({ key: STRING, emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY }) }),
        description: 'Optional trailing options: { key } is a non-empty string echoed as key in the success and failure payloads (absent: no key field); { emit: { success, failure } } routes the { value } payload and the { error } failure',
        optional: true,
      },
    ],
    example: '["random-bytes", 32, { "emit": { "success": "STATE_DRAWN", "failure": "STATE_FAILED" } }]',
    effect: { kind: 'random-bytes', produces: shape({ value: STRING }), failure: 'host-keyed' },
  },
  'credential-status': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'A bare secret knob checks the signed-in user credential; { credential: knob, scope: app | user } explicitly selects a scope. App checks need no viewer and treat absent or empty values as disconnected. User checks require a signed-in viewer and never fall back to app credentials. Success is { connected, label }: label is the non-secret account name stored beside the credential (the email it was signed in as), empty text when it has none; the credential value is never readable.',
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: {},
    returnType: 'void',
    params: [
      { name: 'credential', type: union(STRING, shape({ credential: STRING, scope: union(lit('app'), lit('user')) })), description: 'A secret-typed @config knob (user scope), or a closed credential/scope object with an explicit app or user scope' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { connected } payload and the { error } failure',
        optional: true,
      },
    ],
    example: '["credential-status", { "credential": "@config.apiKey", "scope": "app" }, { "emit": { "success": "STATUS_KNOWN" } }]',
    effect: { kind: 'credential-status', produces: shape({ connected: BOOLEAN, label: STRING }), failure: 'host' },
  },
  'credential-forget': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'Drop the signed-in viewer\'s stored credential named by a secret knob; the success payload is { connected: false, label: "" }. Fails when nobody is signed in.',
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: {},
    returnType: 'void',
    params: [
      { name: 'credential', type: STRING, description: 'A secret-typed @config knob whose value names the credential' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { connected } payload and the { error } failure',
        optional: true,
      },
    ],
    example: '["credential-forget", "@config.googleToken", { "emit": { "success": "DISCONNECTED" } }]',
    effect: { kind: 'credential-forget', produces: shape({ connected: BOOLEAN, label: STRING }), failure: 'host' },
  },
  'identity/sign-in': {
    module: 'core',
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 3,
    description:
      "Bind a verified credential as a session's identity (EXEC-IDENTITY-3): (identity/sign-in verified [session] { emit }). Without session it binds the session the step runs in; with session (a client session id, the request's clientId) it binds that session, which only a step running in the program session may name (a viewer's own step is refused with failure kind not-program-session and validate reports it in a trait mounted on a route page; a session that is not a non-empty string is kind invalid; an ended session is kind session-ended and nothing is bound). Only a Verified, which jws/verify alone makes, is accepted; validate refuses any other type and the kernel refuses an unsealed value with failure kind unsealed. @user becomes the program's [identity] row whose id is the Verified's subject, and a session already signed in is replaced. A [persistent] identity with no row for the subject answers failure kind no-identity (the program creates the row in .lolo and signs in again); a [runtime] identity row is created from the Verified: its declared defaults, id the subject, and each declared field that a claim of the same name carries. The identity takes hold when the step commits, so effects after the sign-in in the same step still read the previous @user. A store that cannot be read answers failure kind store. The success payload is { subject, session } and the failure payload { error, kind, session }, session the one it was for (\"\" for the program session). A server-only effect: a client kernel hands it to the server and never binds an identity itself (EXEC-IDENTITY-4).",
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'verified', type: 'Verified', description: 'The credential jws/verify checked' },
      { name: 'session', type: 'string', description: 'The client session to bind; only a step running in the program session may name one', optional: true },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { subject, session } payload and the { error, kind, session } failure',
        optional: true,
      },
    ],
    example: '["identity/sign-in", "@payload.credential", { "emit": { "success": "SIGNED_IN", "failure": "SIGN_IN_FAILED" } }]',
    effect: { kind: 'custom', produces: shape({ subject: STRING, session: STRING }), failure: 'identity' },
  },
  'identity/sign-out': {
    module: 'core',
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 0,
    maxArity: 2,
    description:
      "Return a session to the anonymous viewer { id: \"anonymous\", role: \"anonymous\" } (EXEC-IDENTITY-3): (identity/sign-out [session] { emit }). Without session it signs out the session the step runs in; a named session follows the rules of identity/sign-in (program-session steps only; kinds not-program-session, invalid, session-ended). The success payload is { subject, session }, the subject that was signed in (anonymous when none was) and the session; the failure payload is { error, kind, session }. Like a sign-in it takes hold when the step commits. A server-only effect.",
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'session', type: 'string', description: 'The client session to sign out; only a step running in the program session may name one', optional: true },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { subject, session } payload and the { error, kind, session } failure',
        optional: true,
      },
    ],
    example: '["identity/sign-out", { "emit": { "success": "SIGNED_OUT" } }]',
    effect: { kind: 'custom', produces: shape({ subject: STRING, session: STRING }), failure: 'identity' },
  },
  'theme/set': {
    module: 'core',
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Bind a theme key as the session's theme (G-CROSS-395, on the identity path): (theme/set key { emit }). The key must be one the program declares: the app's theme, an orbital's own theme, or a key in the app's themes list; any other key, or an empty one, answers failure kind undeclared-theme, and a value that is not a string answers failure kind invalid. @currentTheme in this session is then the key, ahead of every declared theme (the app's and each orbital's own). The theme takes hold when the step commits. Whether a pick is kept beyond the session is the program's: it keeps the key in an entity it declares and calls theme/set from it. The success payload is { theme }; the failure payload is { error, kind }. It runs on whichever side the calling trait runs (runsOn any): a client trait binds the key in the browser's kernel at once, and a server trait's binding reaches the client in its frames; a later binding replaces an earlier one.",
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'key', type: 'string', description: 'A declared theme key, such as "ink-wash-dark"' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { theme } payload and the { error, kind } failure',
        optional: true,
      },
    ],
    example: '["theme/set", "@payload.value", { "emit": { "success": "THEME_SET", "failure": "THEME_REFUSED" } }]',
    effect: { kind: 'custom', produces: shape({ theme: STRING }), failure: 'kind' },
  },
  'theme/clear': {
    module: 'core',
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 0,
    maxArity: 1,
    description:
      "Return the session to its declared theme (G-CROSS-395): (theme/clear { emit }). @currentTheme is again each orbital's own theme or the app's. The success payload is { theme }, the app-level theme now in effect; like theme/set it takes hold when the step commits and runs on whichever side the calling trait runs.",
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { theme } payload and the { error, kind } failure',
        optional: true,
      },
    ],
    example: '["theme/clear", { "emit": { "success": "THEME_CLEARED" } }]',
    effect: { kind: 'custom', produces: shape({ theme: STRING }), failure: 'kind' },
  },
  'locale/set': {
    module: 'core',
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Bind one of the program's declared locales to the session (G-CROSS-941), as theme/set binds a theme: (locale/set code { emit }). A code the program does not declare in `locales`, or an empty one, answers failure kind undeclared-locale, and a value that is not a string answers failure kind invalid. @locale and i18n/t in this session then read the code, ahead of the request's locale; the binding takes hold when the step commits. Whether a pick is kept beyond the session is the program's: it keeps the code on an entity it declares (a person's language) and calls locale/set from it. With { ifUnbound: true } it binds only a session that has no locale yet (a viewer's kept language restored when a page opens), so it never undoes the session's own pick; the success payload is then the locale in force. The success payload is { locale }; the failure payload is { error, kind }. It runs on whichever side the calling trait runs (runsOn any): a client trait binds the locale in the browser's kernel at once, and a server trait's binding reaches the client in its frames; a later binding replaces an earlier one.",
    hasSideEffects: true,
    runsOn: 'any',
    returnType: 'void',
    params: [
      { name: 'code', type: 'string', description: 'A declared locale code, such as "sl"' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { locale } payload and the { error, kind } failure',
        optional: true,
      },
    ],
    example: '["locale/set", "@payload.code", { "emit": { "success": "LOCALE_SET", "failure": "LOCALE_REFUSED" } }]',
    effect: { kind: 'custom', produces: shape({ locale: STRING }), failure: 'kind' },
  },
  'credential-connect': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Ask the host's credential store to make an OAuth grant at a declared https token endpoint (origin in egress) and keep the result under the credential a secret knob names, for the app or the signed-in viewer. grant is authorization_code, refresh_token (the credential's own refresh token, or the stored refresh-token credential refreshCredential names), jwt-bearer (RFC 7523: the store signs an RS256 assertion with the stored Google service-account JSON signingKey names, signing with its private_key, iss its client_email, sub the declared subject or else that email, header kid its private_key_id; subject, audience, scopes and ttlSeconds are declared) json-token (a JSON-body endpoint declared by clientIdField, clientSecretField, accessField, refreshField, expiresInField, refreshEndpoint and refreshBodyField) or client-credentials (RFC 6749 4.4: the client authenticates with clientId and clientSecret in the body or as basic; grantType names the grant_type it sends, client_credentials unless a provider names another, and params the extra non-secret { name, value } parameters, sent in the body or, with paramsIn query, in the token endpoint's query), or metadata (the access token of the account the process runs as, from the Google metadata server; the request names no tokenEndpoint, because the kernel owns that one address, only credential, scope and scopes). credential, clientId, clientSecret, signingKey and refreshCredential are secret knobs; code and verifier are the single-use values, redacted in the journal. When a refresh answers a new refresh token for a credential made from refreshCredential, the store writes it back into that stored credential. A jwt-bearer credential is re-signed, and a client-credentials or metadata credential re-minted, by the store when it expires; a json-token credential renews through its declared refresh endpoint. The program never holds a token. The success payload is { connected, label }; the failure payload is { error, kind } with kind one of unavailable, unsigned, denied, invalid_grant, invalid_client, transport, malformed, refused. A host with no credential store that can connect answers unavailable.",
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: {
      request: true,
      requestKeysByLiteral: {
        key: 'grant',
        required: {
          authorization_code: ['tokenEndpoint', 'code', 'redirectUri', 'clientAuth'],
          refresh_token: ['tokenEndpoint', 'clientAuth'],
          'jwt-bearer': ['tokenEndpoint', 'signingKey', 'audience', 'ttlSeconds'],
          'json-token': ['tokenEndpoint', 'clientId', 'clientSecret', 'clientIdField', 'clientSecretField', 'accessField'],
          'client-credentials': ['tokenEndpoint', 'clientId', 'clientSecret', 'clientAuth'],
          metadata: [],
        },
      },
    },
    returnType: 'void',
    params: [
      {
        name: 'request',
        type: shape(
          {
            credential: STRING,
            scope: union(lit('app'), lit('user')),
            tokenEndpoint: STRING,
            grant: union(lit('authorization_code'), lit('refresh_token'), lit('jwt-bearer'), lit('json-token'), lit('client-credentials'), lit('metadata')),
            code: STRING,
            redirectUri: STRING,
            verifier: STRING,
            clientId: STRING,
            clientSecret: STRING,
            clientAuth: union(lit('body'), lit('basic'), lit('none')),
            scopes: list(STRING),
            refreshCredential: STRING,
            signingKey: STRING,
            subject: STRING,
            audience: STRING,
            ttlSeconds: NUMBER,
            clientIdField: STRING,
            clientSecretField: STRING,
            accessField: STRING,
            refreshField: STRING,
            expiresInField: STRING,
            refreshEndpoint: STRING,
            refreshBodyField: STRING,
            grantType: STRING,
            params: list(shape({ name: STRING, value: STRING })),
            paramsIn: union(lit('body'), lit('query')),
          },
          [
            'scope', 'tokenEndpoint', 'code', 'redirectUri', 'verifier', 'clientId', 'clientSecret', 'clientAuth', 'scopes', 'refreshCredential',
            'signingKey', 'subject', 'audience', 'ttlSeconds', 'clientIdField', 'clientSecretField', 'accessField',
            'refreshField', 'expiresInField', 'refreshEndpoint', 'refreshBodyField', 'grantType', 'params', 'paramsIn',
          ],
        ),
        description:
          'authorization_code: { credential, scope?, tokenEndpoint, grant, code, redirectUri, verifier?, clientId, clientSecret?, clientAuth, scopes? } | refresh_token: { credential, scope?, tokenEndpoint, grant, clientId, clientSecret?, clientAuth, refreshCredential? } | jwt-bearer: { credential, scope?, tokenEndpoint, grant, signingKey, subject?, audience, ttlSeconds, scopes? } | json-token: { credential, scope?, tokenEndpoint, grant, clientId, clientSecret, clientIdField, clientSecretField, accessField, refreshField?, expiresInField?, refreshEndpoint?, refreshBodyField? } | client-credentials: { credential, scope?, tokenEndpoint, grant, clientId, clientSecret, clientAuth, scopes?, grantType?, params?, paramsIn? } | metadata: { credential, scope?, grant, scopes? }',
      },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { connected, label } payload and the { error, kind } failure',
        optional: true,
      },
    ],
    example: '["credential-connect", { "credential": "@config.googleToken", "tokenEndpoint": "https://oauth2.googleapis.com/token", "grant": "authorization_code", "code": "@payload.code", "redirectUri": "https://app.example.com/cb", "clientId": "@config.googleClientId", "clientAuth": "body" }, { "emit": { "success": "CONNECTED", "failure": "CONNECT_FAILED" } }]',
    effect: { kind: 'credential-connect', produces: shape({ connected: BOOLEAN, label: STRING }), failure: 'kind' },
  },
  'access-check': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'Ask the kernel for the verdict of an entity access policy: whether the subject `identity` (an [identity] row, `id` the subject: policy data, never `@user`) may create, read, update or delete row of entity, evaluated by the same evaluator fetch and persist enforce. The success payload is { allowed }; an entity with no policy for the action allows every subject, a null identity is nobody. An entity the program does not declare, an unknown action or a request missing a key, or one that still names the removed `viewer` field, fails with { error }.',
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: {},
    returnType: 'void',
    params: [
      {
        name: 'request',
        type: shape({
          entity: STRING,
          action: union(lit('create'), lit('read'), lit('update'), lit('delete')),
          row: ENTITY_REF,
          identity: nullable(ENTITY_REF),
        }),
        description: 'The entity name, the action, the candidate row (the incoming data for create, the existing row otherwise) and the identity (an [identity] row, `id` the subject; null for nobody)',
      },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the { allowed } payload and the { error } failure',
        optional: true,
      },
    ],
    example: '["access-check", { "entity": "Task", "action": "create", "row": { "ownerId": "u1" }, "identity": { "id": "u1" } }, { "emit": { "success": "CHECKED", "failure": "CHECK_FAILED" } }]',
    effect: { kind: 'access-check', produces: shape({ allowed: BOOLEAN }), failure: 'host' },
  },
  'credential-list': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Raw credential inventory: whether the host's credential store can encrypt, the rows it holds (service, name and, for a secret of eight or more characters, its last four; never a value), the declared credential names the host's own environment holds (env: name and, for a value of eight or more characters, its last four; empty on a host that reads no environment), the credentials the registered programs declare (group, envVar, description) and the services registry's catalog (name, backend, credentials with envVar, required, description). Masking and the role gate are the std-credential-admin program's. The success payload is { enabled, entries, env, declared, services }.",
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: { request: true },
    returnType: 'void',
    params: [
      { name: 'request', type: shape({ service: STRING }, ['service']), description: 'An optional { service } filter' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the result payload and the { error, code } failure',
        optional: true,
      },
    ],
    example: '["credential-list", { "service": "llm" }, { "emit": { "success": "LISTED" } }]',
    effect: { kind: 'credential-list', produces: shape({ enabled: BOOLEAN, entries: list(shape({ service: STRING, name: STRING, last4: STRING }, ['last4'])), env: list(shape({ name: STRING, last4: STRING }, ['last4'])), declared: list(openShape({ group: STRING, envVar: STRING, description: STRING })), services: list(shape({ name: STRING, backend: STRING, credentials: list(shape({ envVar: STRING, required: BOOLEAN, description: STRING })) }, ['backend'])) }), failure: 'credential-admin' },
  },
  'credential-set': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Store a credential value encrypted in the host's credential store; only a credential the named service or program group declares is accepted. The kernel gates it only on the program grant `credentials: [admin]`; it checks no @user.role. Who may call it is the role check of the std-credential-admin atom, which a program holding that grant composes (orb lint credential-admin-composed). The success payload is { saved }; the value is never echoed or logged.",
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: { request: true },
    returnType: 'void',
    params: [
      { name: 'request', type: shape({ service: STRING, envVar: STRING, value: STRING }), description: '{ service, envVar, value }' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the result payload and the { error, code } failure',
        optional: true,
      },
    ],
    example: '["credential-set", { "service": "KeysOrbital", "envVar": "ALMADAR_API_KEY_SALT", "value": "@payload.value" }, { "emit": { "success": "SAVED" } }]',
    effect: { kind: 'credential-set', produces: shape({ saved: BOOLEAN }), failure: 'credential-admin' },
  },
  'credential-remove': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Delete a stored credential row so resolution falls back to the environment; only a declared credential is accepted. The kernel gates it only on the program grant `credentials: [admin]`; it checks no @user.role. Who may call it is the role check of the std-credential-admin atom, which a program holding that grant composes (orb lint credential-admin-composed). The success payload is { removed }.",
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: { request: true },
    returnType: 'void',
    params: [
      { name: 'request', type: shape({ service: STRING, envVar: STRING }, ['service']), description: '{ envVar, service? }: the stored row is named by envVar' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the result payload and the { error, code } failure',
        optional: true,
      },
    ],
    example: '["credential-remove", { "service": "KeysOrbital", "envVar": "ALMADAR_API_KEY_SALT" }, { "emit": { "success": "REMOVED" } }]',
    effect: { kind: 'credential-remove', produces: shape({ removed: BOOLEAN }), failure: 'credential-admin' },
  },
  'credential-test': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      "Credential presence check: whether the store or the environment holds a non-empty value for the credential envVar names. Presence only, never a live probe. The kernel gates it only on the program grant `credentials: [admin]`; it checks no @user.role. Who may call it is the role check of the std-credential-admin atom, which a program holding that grant composes (orb lint credential-admin-composed). The success payload is { held }.",
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: { request: true },
    returnType: 'void',
    params: [
      { name: 'request', type: shape({ envVar: STRING }), description: '{ envVar }' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the result payload and the { error, code } failure',
        optional: true,
      },
    ],
    example: '["credential-test", { "envVar": "OPENAI_API_KEY" }, { "emit": { "success": "TESTED" } }]',
    effect: { kind: 'credential-test', produces: shape({ held: BOOLEAN }), failure: 'credential-admin' },
  },
  'credential-mode': {
    module: 'core',
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'Switch the host\'s integrations mode flag between "mock" and "real"; the host may refuse (mock under production). The kernel gates it only on the program grant `credentials: [admin]`; it checks no @user.role. Who may call it is the role check of the std-credential-admin atom, which a program holding that grant composes (orb lint credential-admin-composed). The success payload is { mode }.',
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: { request: true },
    returnType: 'void',
    params: [
      { name: 'request', type: shape({ mode: union(lit('mock'), lit('real')) }, ['mode']), description: '{ mode?: "mock" | "real" }: with mode it switches, without it reads the mode' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the result payload and the { error, code } failure',
        optional: true,
      },
    ],
    example: '["credential-mode", { "mode": "real" }, { "emit": { "success": "MODE_SET" } }]',
    effect: { kind: 'credential-mode', produces: shape({ mode: STRING }), failure: 'credential-admin' },
  },
  'credential-rotate': {
    module: 'core',
    category: 'effect',
    minArity: 0,
    maxArity: 1,
    description:
      "Re-encrypt every stored credential row under the current master key. It takes no request, only the optional options. The kernel gates it only on the program grant `credentials: [admin]`; it checks no @user.role. Who may call it is the role check of the std-credential-admin atom, which a program holding that grant composes (orb lint credential-admin-composed). The success payload is { rotated, alreadyCurrent, unreadable }.",
    hasSideEffects: true,
    runsOn: 'server',
    closedCall: {},
    returnType: 'void',
    params: [
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } } routes the result payload and the { error, code } failure',
        optional: true,
      },
    ],
    example: '["credential-rotate", { "emit": { "success": "ROTATED" } }]',
    effect: { kind: 'credential-rotate', produces: shape({ rotated: NUMBER, alreadyCurrent: NUMBER, unreadable: NUMBER }), failure: 'credential-admin' },
  },
  'oauth-authorize': {
    module: 'core',
    // emit key order: effect/oauth.rs:20
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 2,
    maxArity: 3,
    description:
      'Start an OAuth authorization for a client: (oauth-authorize CLIENT { redirectUri, scope?, subject?, params? } { emit }). The state and the PKCE verifier are drawn from the host CSPRNG (journaled); the pending grant, verifier included, stays with the host and is consumed once by an oauth-client connect or code. A client described by an issuer needs its discovery to have run first. A host that can open the consent page for the person (a browser extension) does so and returns the authorization code it got in code; every other host answers code as empty text and the program carries authUrl to the person. The success payload is { authUrl, state, code }; the failure payload is { error, code, reason }.',
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'client', type: OAUTH_CLIENT, description: 'The OAuth client: tag, mode, issuer XOR endpoints, secret-knob clientId / clientSecret, clientAuth' },
      {
        name: 'authorize',
        type: openShape({ redirectUri: STRING, scope: union(STRING, list(STRING)), subject: STRING, params: mapOf(STRING, STRING) }),
        description: 'The redirect URI, the scopes, the subject that must complete the grant, extra authorization parameters',
      },
      {
        name: 'options',
        type: openShape({ key: STRING, emit: openShape({ success: EVENT_KEY, failure: EVENT_KEY }) }),
        description: 'Optional trailing options: { key } is a non-empty string echoed as key in the success and failure payloads; { emit: { success, failure } } routes the result',
        optional: true,
      },
    ],
    example: '["oauth-authorize", { "tag": "google", "mode": "real", "issuer": "@config.issuer", "clientId": "@config.id", "clientSecret": "@config.secret", "clientAuth": "post" }, { "redirectUri": "https://app.example.com/cb", "scope": ["openid"] }, { "emit": { "success": "AUTH_URL" } }]',
    effect: { kind: 'oauth-authorize', produces: shape({ authUrl: STRING, state: STRING, code: STRING }) },
  },
  'oauth-connection-status': {
    module: 'core',
    // emit key order: effect/oauth.rs:20
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'The signed-in viewer\'s connection to a provider (google, github or auth0): (oauth-connection-status PROVIDER { emit }). The success payload is the connection row { provider, connected, account, avatarUrl, scope, connectedAt }; the tokens are never readable. Fails not-signed-in when nobody is signed in.',
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'provider', type: OAUTH_PROVIDER, description: 'google, github or auth0' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } }',
        optional: true,
      },
    ],
    example: '["oauth-connection-status", "google", { "emit": { "success": "CONNECTION" } }]',
    effect: { kind: 'oauth-connection-status', produces: OAUTH_CONNECTION },
  },
  'oauth-connection-forget': {
    module: 'core',
    // emit key order: effect/oauth.rs:20
    emitKeys: ['success', 'failure'],
    category: 'effect',
    minArity: 1,
    maxArity: 2,
    description:
      'Drop the signed-in viewer\'s connection to a provider: (oauth-connection-forget PROVIDER { emit }). The success payload is the disconnected connection row. Fails not-signed-in when nobody is signed in.',
    hasSideEffects: true,
    runsOn: 'server',
    returnType: 'void',
    params: [
      { name: 'provider', type: OAUTH_PROVIDER, description: 'google, github or auth0' },
      {
        name: 'options',
        type: HOST_CALL_ENVELOPE,
        description: 'Optional trailing options: { emit: { success, failure } }',
        optional: true,
      },
    ],
    example: '["oauth-connection-forget", "google", { "emit": { "success": "DISCONNECTED" } }]',
    effect: { kind: 'oauth-connection-forget', produces: OAUTH_CONNECTION },
  },
  'render-ui': {
    visual: { form: 'actuator', glyph: 'M-1 -1 L1 -1 L1 1 L-1 1 Z M0 -1 L0 1 M-1 0 L1 0' },
    module: 'core',
    category: 'effect',
    minArity: 2,
    maxArity: 2,
    description: 'Render a pattern into a UI slot',
    hasSideEffects: true,
    runsOn: 'client',
    forwardedToClient: true,
    returnType: 'void',
    params: [
      { name: 'slot', type: UI_SLOT, description: 'Target UI slot (main, sidebar, modal, hud, ...)' },
      {
        name: 'pattern',
        type: {
          kind: 'union',
          of: [
            { kind: 'object', fields: { patternType: PATTERN_TYPE }, open: true },
            { kind: 'literal', value: null },
          ],
        },
        description: 'Pattern config (or null to clear the slot)',
      },
    ],
    example: '["render-ui", "main", { "patternType": "entity-table", "columns": ["name"] }]',
    effect: { kind: 'render-ui' },
  },
};

/**
 * Get all core operator names.
 */
export function getCoreOperators(): string[] {
  return Object.keys(CORE_OPERATORS);
}
