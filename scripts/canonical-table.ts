/**
 * The pure part of `generate-rust.ts`: the `canonical-operators.json` table built from STD_OPERATORS, preserving the
 * curated docs fields of the table it replaces. The script writes it; `__tests__/operator-table-generated.test.ts`
 * holds the checked-in file to it, so the file is only ever generated.
 */

import { STD_OPERATORS, operatorVisualForm } from '../registry.js';
import type { OperatorVisualForm, ClosedCallMeta, EffectHost, FailableMeta, RejectsMeta, EffectFamily, OsGrantNeed, ResultByOptionMeta, ResultSign, OperatorEffectMeta, OperatorTypeRef, RunsOn, StdOperatorMeta, StdModule, CredentialSlotMeta } from '../types.js';

// ============================================================================
// Category metadata (which platforms the category targets)
// ============================================================================

export const CATEGORY_META: Record<string, { description: string; target: string[] }> = {
    arithmetic: { description: 'Numeric operations', target: ['ts', 'rust'] },
    comparison: { description: 'Value comparison', target: ['ts', 'rust'] },
    logic: { description: 'Boolean logic', target: ['ts', 'rust'] },
    control: { description: 'Control flow', target: ['ts', 'rust'] },
    effect: { description: 'Side effects (runtime only)', target: ['ts'] },
    collection: { description: 'Collection operations', target: ['ts', 'rust'] },
    'std-math': { description: 'Math utilities', target: ['ts', 'rust'] },
    'std-str': { description: 'String utilities', target: ['ts', 'rust'] },
    'std-array': { description: 'Array utilities', target: ['ts', 'rust'] },
    'std-object': { description: 'Object utilities', target: ['ts', 'rust'] },
    'std-json': { description: 'JSON parsing/serialization', target: ['ts', 'rust'] },
    'std-csv': { description: 'CSV parsing', target: ['ts', 'rust'] },
    'std-time': { description: 'Date/time utilities', target: ['ts', 'rust'] },
    'std-validate': { description: 'Validation utilities', target: ['ts', 'rust'] },
    'std-format': { description: 'Formatting utilities', target: ['ts', 'rust'] },
    'std-entity': { description: 'The program\'s declared entities', target: ['ts', 'rust'] },
    'std-i18n': { description: 'Message catalogs', target: ['ts', 'rust'] },
    'std-prob': { description: 'Probabilistic programming', target: ['ts', 'rust'] },
    'std-os': { description: 'OS-level event watchers for system triggers', target: ['ts'] },
    'std-mem': { description: 'Kernel-owned memory: arenas, blocks and borrows (EXEC-METAL)', target: ['ts'] },
    'std-mem-read': { description: 'Pure reads of borrowed kernel memory (EXEC-METAL-3)', target: ['rust'] },
    'std-signal': { description: 'Domain-free numeric signal primitives over PCM and number lists', target: ['ts', 'rust'] },
    'std-kernel': { description: 'Kernel-owned queue reordering (EXEC-METAL-5)', target: ['ts'] },
    'std-ffi': { description: 'Granted native foreign-function calls (EXEC-METAL-2)', target: ['ts'] },
    'std-gpu': { description: 'Granted GPU device, resource, submit and readback asks (host-answered)', target: ['ts'] },
    'std-proc-read': { description: 'Pure reads of the processes the kernel holds (EXEC-METAL-8)', target: ['rust'] },
    'std-sched-read': { description: 'Pure reads of the scheduler the kernel runs on (EXEC-METAL-8)', target: ['rust'] },
    'std-clock-read': { description: 'Pure reads of the kernel clock: its armed deadlines and next wake (EXEC-METAL-9)', target: ['rust'] },
    'std-kernel-read': { description: 'Pure kernel introspection and granted operator application (EXEC-METAL)', target: ['rust'] },
    'std-kv': { description: 'Key-value row stores; the host picks the medium', target: ['ts'] },
    'std-browser': { description: 'Browser device APIs (file picker, clipboard, geolocation) — client host effects', target: ['ts'] },
      'std-composition': { description: 'Behavior composition (compile-time)', target: ['ts', 'rust'] },
    'std-llm': { description: 'LLM interaction substrate (runtime)', target: ['ts'] },
    'std-workspace': { description: 'Workspace I/O substrate (runtime)', target: ['ts'] },
    'std-audio': { description: 'Host audio asks (play, stop, music) — client host effects', target: ['ts'] },
    'std-auth': { description: 'Host session asks (sign-in, sign-out) — client host effects', target: ['ts'] },
    'std-session': { description: 'Session state substrate (runtime)', target: ['ts'] },
    'std-memory': { description: 'Agent memory substrate (runtime)', target: ['ts'] },
    'std-codec': { description: 'Byte codecs and digests (base64, sha256, md5, hmac-sha256)', target: ['ts', 'rust'] },
    'std-behavior': { description: 'Behavior reflection effects (catalog, describe, source)', target: ['ts'] },
    'std-behavior-value': { description: 'Behaviors as first-class values (pure)', target: ['ts', 'rust'] },
    'std-program': { description: 'Read, print and evaluate programs held as data', target: ['ts'] },
    'std-vec': { description: '2D/3D vector math', target: ['ts', 'rust'] },
    'std-geo': { description: '2D collision and geometry', target: ['ts', 'rust'] },
    'std-grid': { description: 'Tile/cell coordinate operations', target: ['ts', 'rust'] },
    'std-anim': { description: 'Sprite animation helpers', target: ['ts', 'rust'] },
    'std-ease': { description: 'Easing and interpolation curves', target: ['ts', 'rust'] },
    'std-color': { description: 'CSS colour contrast and luminance (WCAG 2.2)', target: ['ts', 'rust'] },
    'std-noise': { description: 'Coherent noise (procedural gen)', target: ['ts', 'rust'] },
    'std-path': { description: 'Grid pathfinding', target: ['ts', 'rust'] },
};

// ============================================================================
// JSON artifact
// ============================================================================

export interface CanonicalOperatorEntry {
    opId: number;
    category: string;
    minArity: number;
    maxArity: number | null;
    returnType: OperatorTypeRef;
    description: string;
    hasSideEffects?: boolean;
    module?: StdModule;
    /**
     * Schema v2 effect metadata (see docs/Almadar_Operators_Migration.md §"Proposed schema (v2)").
     * Populated only when `hasSideEffects: true`. The Rust compiler reads this
     * field to type-check `emit: { success: "X" }` configs at call sites
     * (Almadar_Entity_V2_Plan.md P0.7/P0.8). Emitting is gated on
     * `meta.effect` presence so pre-v2 operators omit the field entirely and
     * the Rust deserializer's `#[serde(default)]` picks up the absence
     * cleanly.
     */
    effect?: OperatorEffectMeta;
    /**
     * F2 plan: input-dependent return-type tag for operators whose actual
     * return type comes from their argument expressions, not the static
     * `returnType` field. Validator (L2.5 + future binding-type rules)
     * reads this first and derives the concrete type from the call site.
     * Omitted for operators with fixed return types.
     */
    returnSemantics?: string;
    /**
     * 0-indexed argument position of the operator's lambda/callback, when it
     * takes one (`acceptsLambda`). The L2 validator uses it to reject a
     * `(fn …)` form found in any OTHER argument position — the decidable
     * wrong-arg-order class (e.g. `(array/reduce arr (fn …) init)`).
     */
    lambdaArgPosition?: number;
    /** How the evaluator runs the operator (`strict` or `form`, EXEC-EVAL-3b). */
    evaluation?: 'strict' | 'site' | 'form';
    lazyOperands?: number[];
    /** The answer follows from the operands alone (EXEC-PERF-2). */
    pure?: true;
    /** The answer also follows from the viewer's locale and the message catalogs. */
    readsLocale?: true;
    drawsEntropy?: true;
    /** The orb release each option first exists in (`<param>/<key>`), read by the compiler's E1 check. */
    optionSince?: Record<string, string>;
    /** The AVL circuit form every reader draws this operator with (`operatorVisualForm`). */
    visual: { form: OperatorVisualForm; infix?: boolean; glyph?: string };
    failable?: FailableMeta;
    rejects?: RejectsMeta;
    sign?: ResultSign;
    busExcluded?: string[];
    kernelProduced?: string[];
    targetOptions?: string[];
    resultByOption?: ResultByOptionMeta;
    closedCall?: ClosedCallMeta;
    defaultPorts?: Record<string, number>;
    grant?: OsGrantNeed[];
    emitKeys?: string[];
    family?: EffectFamily;
    runsOn?: RunsOn;
    forwardedToClient?: boolean;
    endsHostCredential?: boolean;
    host?: EffectHost;
    /** 0-indexed argument naming a data effect's target entity; the effect runs where that entity lives. */
    entityArgPosition?: number;
    pattern?: string;
    credentialSlots?: CredentialSlotMeta[];
    /** Derived by orbital-core (`OPERATOR_WALK_METADATA_WRITE=<file> cargo test -p orbital-compiler --test it runs_on_drift`), merged into the table, never authored here; pinned by that test. */
    valueSourceSlots?: unknown;
    fieldProjection?: unknown;
    /** Enrichment (docs): human title, parameter docs, lolo examples, provenance. */
    title?: string;
    params?: { name: string; type: unknown; description?: string; optional?: boolean; defaultValue?: unknown }[];
    examples?: string[];
    docsSource?: string;
}

export interface CanonicalOperatorTable {
    version: string;
    description: string;
    generated: string;
    categories: Record<string, { description: string; target: string[] }>;
    opIdNext: number;
    operators: Record<string, CanonicalOperatorEntry>;
}

/** Convert a module-source JSON-array example (`["math/abs", -5] // => 5`) to the lolo form the enriched registry and the playground use (`(math/abs -5) // => 5`). */
function jsonExampleToLolo(example: string): string | undefined {
    const commentIdx = example.indexOf(' //');
    const exprPart = commentIdx > 0 ? example.slice(0, commentIdx).trim() : example.trim();
    const suffix = commentIdx > 0 ? example.slice(commentIdx) : '';
    let arr: unknown;
    try {
        arr = JSON.parse(exprPart);
    } catch {
        return undefined;
    }
    if (!Array.isArray(arr) || arr.length === 0 || typeof arr[0] !== 'string') return undefined;
    const arg = (a: unknown): string => {
        if (typeof a === 'string') return a.startsWith('@') ? a : JSON.stringify(a);
        if (a !== null && typeof a === 'object') return JSON.stringify(a);
        return String(a);
    };
    const args = arr.slice(1).map(arg);
    return `(${arr[0]}${args.length ? ' ' + args.join(' ') : ''})${suffix}`;
}

export function toCanonicalEntry(
    name: string,
    meta: StdOperatorMeta,
    opId: number,
    existing?: CanonicalOperatorEntry
): CanonicalOperatorEntry {
    const form = operatorVisualForm(name);
    if (!form) throw new Error(`no visual form for ${name}`);
    const entry: CanonicalOperatorEntry = {
        opId,
        category: meta.category,
        minArity: meta.minArity,
        maxArity: meta.maxArity,
        returnType: meta.returnType,
        description: meta.description,
        module: meta.module,
        visual: { form, ...(meta.visual?.infix ? { infix: true } : {}), ...(meta.visual?.glyph ? { glyph: meta.visual.glyph } : {}) },
    };
    if (meta.hasSideEffects) entry.hasSideEffects = true;
    if (meta.effect) entry.effect = meta.effect;
    if (meta.returnSemantics) entry.returnSemantics = meta.returnSemantics;
    if (meta.failable) entry.failable = meta.failable;
    if (meta.rejects) entry.rejects = meta.rejects;
    if (meta.sign) entry.sign = meta.sign;
    if (meta.busExcluded) entry.busExcluded = meta.busExcluded;
    if (meta.kernelProduced) entry.kernelProduced = meta.kernelProduced;
    if (meta.targetOptions) entry.targetOptions = meta.targetOptions;
    if (meta.resultByOption) entry.resultByOption = meta.resultByOption;
    if (meta.closedCall) entry.closedCall = meta.closedCall;
    if (meta.grant) entry.grant = meta.grant;
    if (meta.defaultPorts) entry.defaultPorts = meta.defaultPorts;
    if ((meta.emitKeys?.includes('cancelled') ?? false) !== (meta.effect?.cancelled === true)) throw new Error(`${name}: emitKeys lists cancelled exactly when its effect declares cancelled`);
    if (meta.emitKeys) entry.emitKeys = meta.emitKeys;
    if (meta.family) entry.family = meta.family;
    if (meta.runsOn) entry.runsOn = meta.runsOn;
    if (meta.forwardedToClient) entry.forwardedToClient = true;
    if (meta.endsHostCredential) entry.endsHostCredential = true;
    if (meta.host) entry.host = meta.host;
    if (meta.entityArgPosition != null) entry.entityArgPosition = meta.entityArgPosition;
    if (meta.pattern) entry.pattern = meta.pattern;
    if (meta.credentialSlots) entry.credentialSlots = meta.credentialSlots;
    if (meta.acceptsLambda && meta.lambdaArgPosition != null) {
        entry.lambdaArgPosition = meta.lambdaArgPosition;
    }
    if (meta.evaluation) entry.evaluation = meta.evaluation;
    if (meta.lazyOperands) entry.lazyOperands = meta.lazyOperands;
    if (meta.pure) entry.pure = true;
    if (meta.readsLocale) entry.readsLocale = true;
    if (meta.drawsEntropy) entry.drawsEntropy = true;
    if (meta.optionSince) entry.optionSince = meta.optionSince;
    if (existing?.valueSourceSlots !== undefined) entry.valueSourceSlots = existing.valueSourceSlots;
    if (existing?.fieldProjection !== undefined) entry.fieldProjection = existing.fieldProjection;
    // Docs enrichment: existing curated fields win; the module source's
    // `example` is the fallback so regeneration never drops enrichment.
    // `params` is the type contract both evaluators check (D-12), so the module source always wins.
    const title = existing?.title;
    if (title) entry.title = title;
    const params = meta.params ?? existing?.params;
    if (params && params.length > 0) entry.params = params;
    if (meta.exampleSource === 'module' && !meta.example) throw new Error('module-owned examples require an example');
    const examples =
        meta.exampleSource !== 'module' && existing?.examples && existing.examples.length > 0
            ? existing.examples
            : meta.example
              ? [jsonExampleToLolo(meta.example) ?? meta.example]
              : undefined;
    if (examples) entry.examples = examples;
    const docsSource = meta.exampleSource === 'module' ? 'module' : existing?.docsSource ?? (examples && !existing?.examples ? 'generated' : undefined);
    if (docsSource) entry.docsSource = docsSource;
    return entry;
}

/**
 * The table the module sources generate, keeping the curated docs fields of `existing` (the table it replaces).
 * An operator keeps its `opId`; a new one takes `opIdNext` and counts up, so ids are append-only and never reused.
 * `opIdNext` must be above every id ever issued, retired ones included (`opid-lock.json`).
 */
export function canonicalOperatorTable(
    existing: Record<string, CanonicalOperatorEntry>,
    generated: string,
    issued: Record<string, number>,
    opIdNext: number
): CanonicalOperatorTable {
    const operators: Record<string, CanonicalOperatorEntry> = {};
    let next = opIdNext;
    for (const name of Object.keys(STD_OPERATORS).sort()) {
        const opId = issued[name] ?? next++;
        operators[name] = toCanonicalEntry(name, STD_OPERATORS[name], opId, existing[name]);
    }
    return {
        version: '2.0.0',
        description:
            'Canonical operator registry for Almadar. Generated from @almadar/std/modules. Consumed by orbital-compiler via include_str!.',
        generated,
        categories: CATEGORY_META,
        opIdNext: next,
        operators,
    };
}
