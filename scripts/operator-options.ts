/**
 * The Rust option readers of the `program/*`, `kernel/*` and `behavior/*` operators, generated from the operator table
 * (K6-3): one struct per record parameter, read from the evaluated options value, so a handler cannot read a field the
 * table does not declare. `generate-rust.ts` writes it; `__tests__/operator-table-generated.test.ts` holds the
 * checked-in file to it.
 */

import type { CanonicalOperatorEntry } from './canonical-table.js';

export const OPERATOR_OPTIONS_RUST_PATH = 'orbital-rust/crates/orbital-core/crates/base/src/generated/operator_options.rs';

const SCOPE = /^(program|kernel|behavior)\/|^(proc|sched|clock)\/submit$/;
/** The fields the step takes off an effect's options record before the operator reads it (load_check `effect_options`). */
const TAKEN_OFF = ['key', 'emit'];

/** An operator table type: a type name, or a tagged node (the fields each `kind` uses). */
type Ty = string | TyNode;
interface TyNode {
    kind: string;
    of?: Ty | Ty[];
    key?: Ty;
    value?: unknown;
    fields?: Record<string, Ty>;
    open?: boolean;
    optional?: string[];
}

const KEYWORDS = new Set(
    'as async await break const continue dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return static struct trait true type unsafe use where while abstract become box do final macro override priv try typeof unsized virtual yield'.split(' ')
);

function rustField(name: string): string {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`operator option field \`${name}\` is not an identifier`);
    const snake = name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
    if (snake === 'self' || snake === 'super' || snake === 'crate') return `${snake}_`;
    return KEYWORDS.has(snake) ? `r#${snake}` : snake;
}

function pascal(text: string): string {
    return text
        .split(/[^A-Za-z0-9]+/)
        .filter(Boolean)
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join('');
}

const kindOf = (ty: Ty): string => (typeof ty === 'string' ? ty : ty.kind);
const node = (ty: Ty): TyNode => (typeof ty === 'string' ? { kind: ty } : ty);
function itemOf(ty: Ty): Ty {
    const of = node(ty).of;
    if (of === undefined || Array.isArray(of)) throw new Error(`a ${kindOf(ty)} type with no item type`);
    return of;
}
function isTy(value: unknown): value is Ty {
    return typeof value === 'string' || (typeof value === 'object' && value !== null && 'kind' in value && typeof value.kind === 'string');
}
function valueOf(ty: Ty): Ty {
    const value = node(ty).value;
    if (isTy(value)) return value;
    throw new Error(`a ${kindOf(ty)} type with no value type`);
}
const alts = (ty: Ty): Ty[] => (typeof ty === 'object' && ty.kind === 'union' ? (Array.isArray(ty.of) ? ty.of : []) : [ty]);
const isNull = (ty: Ty): boolean => typeof ty === 'object' && ty.kind === 'literal' && ty.value === null;
const isWord = (ty: Ty): boolean => typeof ty === 'object' && ty.kind === 'literal' && typeof ty.value === 'string';

/** The type with a `null` alternative taken off, and whether it had one. */
function nonNull(ty: Ty): { ty: Ty; nullable: boolean } {
    const all = alts(ty);
    const kept = all.filter((alt) => !isNull(alt));
    if (kept.length === all.length) return { ty, nullable: false };
    if (kept.length === 0) throw new Error('an option typed only null');
    return { ty: kept.length === 1 ? kept[0] : { kind: 'union', of: kept }, nullable: true };
}

/** The literal words of a union of string literals, or a single literal. */
function words(ty: Ty): string[] | undefined {
    const all = alts(ty);
    return all.every(isWord) ? all.map((alt) => String(node(alt).value)) : undefined;
}

function joinOr(parts: string[]): string {
    return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;
}

function joinAnd(parts: string[]): string {
    return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** How a refusal names what the field takes. */
function phrase(ty: Ty): string {
    switch (kindOf(ty)) {
        case 'string':
            return 'text';
        case 'boolean':
            return 'true or false';
        case 'number':
            return 'a number';
        case 'literal':
            return JSON.stringify(node(ty).value);
        case 'union':
            return joinOr(alts(ty).flatMap((alt) => (kindOf(alt) === 'boolean' ? ['true', 'false'] : [phrase(alt)])));
        case 'array':
            return `a list of ${plural(itemOf(ty))}`;
        case 'map':
            return `a record of ${plural(valueOf(ty))} values`;
        case 'object':
            return 'a record';
        default:
            return typeof ty === 'string' ? `${/^[AEIOU]/i.test(ty) ? 'an' : 'a'} ${ty}` : 'a value';
    }
}

function plural(ty: Ty): string {
    const literal = words(ty);
    if (literal) return joinAnd(literal.map((word) => JSON.stringify(word)));
    switch (kindOf(ty)) {
        case 'string':
            return 'text';
        case 'boolean':
            return 'booleans';
        case 'number':
            return 'numbers';
        case 'object':
            return 'records';
        case 'union':
            return joinOr(alts(ty).map(plural));
        case 'literal':
            return phrase(ty);
        default:
            return typeof ty === 'string' ? `${ty}s` : 'values';
    }
}

/** A Rust boolean expression: whether the `&Value` named `v` is of `ty` (records and opaque types by kind only). */
function fits(v: string, ty: Ty, depth: number): string {
    switch (kindOf(ty)) {
        case 'string':
            return `matches!(${v}, Value::String(_))`;
        case 'boolean':
            return `matches!(${v}, Value::Bool(_))`;
        case 'number':
            return `${v}.is_numeric()`;
        case 'literal': {
            const value = node(ty).value;
            if (value === null) return `${v}.is_null()`;
            if (typeof value === 'string') return `${v}.as_str() == Some(${JSON.stringify(value)})`;
            if (typeof value === 'boolean') return `${v}.as_bool() == Some(${value})`;
            if (typeof value === 'number') return `${v}.as_number() == Some(${Number.isInteger(value) ? `${value}.0` : value})`;
            throw new Error(`a literal option value of type ${typeof value}`);
        }
        case 'union': {
            const each = alts(ty).map((alt) => fits(v, alt, depth));
            return each.includes('true') ? 'true' : each.join(' || ');
        }
        case 'array': {
            const item = `item${depth}`;
            const inner = fits(item, itemOf(ty), depth + 1);
            return inner === 'true' ? `${v}.is_array()` : `${v}.as_array().is_some_and(|items| items.iter().all(|${item}| ${inner}))`;
        }
        case 'map': {
            const item = `item${depth}`;
            const inner = fits(item, valueOf(ty), depth + 1);
            return inner === 'true'
                ? `${v}.as_object().is_some()`
                : `${v}.as_object().is_some_and(|fields| fields.values().all(|${item}| ${inner}))`;
        }
        case 'object':
            return `${v}.as_object().is_some()`;
        default:
            return 'true';
    }
}

/** The Rust type a field holds (null taken off) and the expression reading it from the `&Value` named `v`, `None` on a misfit. */
function reader(ty: Ty): { rust: string; read: string; any?: boolean } {
    const literal = words(ty);
    if (literal) {
        return { rust: 'String', read: `v.as_str().filter(|word| [${literal.map((w) => JSON.stringify(w)).join(', ')}].contains(word)).map(|word| word.to_string())` };
    }
    switch (kindOf(ty)) {
        case 'string':
            return { rust: 'String', read: 'v.as_str().map(|text| text.to_string())' };
        case 'boolean':
            return { rust: 'bool', read: 'v.as_bool()' };
        case 'number':
            return { rust: 'f64', read: 'v.as_number()' };
        case 'array': {
            const of = itemOf(ty);
            const items = words(of);
            if (items) {
                return {
                    rust: 'Vec<String>',
                    read: `v.as_array().and_then(|items| items.iter().map(|item| item.as_str().filter(|word| [${items.map((w) => JSON.stringify(w)).join(', ')}].contains(word)).map(|word| word.to_string())).collect::<Option<Vec<String>>>())`,
                };
            }
            if (kindOf(of) === 'string') {
                return { rust: 'Vec<String>', read: 'v.as_array().and_then(|items| items.iter().map(|item| item.as_str().map(|text| text.to_string())).collect::<Option<Vec<String>>>())' };
            }
            break;
        }
    }
    const check = fits('v', ty, 0);
    return { rust: 'Value', read: check === 'true' ? 'v.clone()' : `bool::then(${check}, || v.clone())`, any: check === 'true' };
}

interface Reader {
    operator: string;
    index: number;
    param: string;
    name: string;
    open: boolean;
    takesOff: boolean;
    command: boolean;
    fields: { key: string; rust: string; ty: Ty; required: boolean; nullable: boolean }[];
}

/** The `{ <name>: { ...record } }` alternatives of a submit list's command type, each with its record. */
function commandsOf(ty: Ty): { name: string; record: TyNode }[] {
    if (typeof ty !== 'object' || ty.kind !== 'array') return [];
    return alts(itemOf(ty)).flatMap((alt) => {
        if (typeof alt !== 'object' || alt.kind !== 'object' || !alt.fields) return [];
        const keys = Object.keys(alt.fields);
        const record = keys.length === 1 ? alt.fields[keys[0]] : undefined;
        if (record === undefined || typeof record !== 'object' || record.kind !== 'object' || !record.fields) return [];
        return [{ name: keys[0], record }];
    });
}

function readersOf(operators: Record<string, CanonicalOperatorEntry>): Reader[] {
    const out: Reader[] = [];
    const names = new Set<string>();
    for (const operator of Object.keys(operators).filter((name) => SCOPE.test(name)).sort()) {
        (operators[operator].params ?? []).forEach((param, index) => {
            const record = param.type;
            if (isTy(record)) {
                for (const command of commandsOf(record)) {
                    const declared = command.record.fields ?? {};
                    const optional = new Set(command.record.optional ?? []);
                    const open = command.record.open === true;
                    const name = `${pascal(operator)}${pascal(command.name)}`;
                    names.add(name);
                    out.push({
                        operator,
                        index,
                        param: command.name,
                        name,
                        open,
                        takesOff: false,
                        command: true,
                        fields: Object.keys(declared).map((key) => {
                            const { ty: inner, nullable } = nonNull(declared[key]);
                            return { key, rust: rustField(key), ty: inner, required: !open && !optional.has(key), nullable };
                        }),
                    });
                }
            }
            if (!isTy(record) || typeof record !== 'object' || record.kind !== 'object' || !record.fields) return;
            const declared = record.fields;
            const takesOff = 'emit' in declared;
            const keys = Object.keys(declared).filter((key) => !(takesOff && TAKEN_OFF.includes(key)));
            if (keys.length === 0) return;
            let name = `${pascal(operator)}${pascal(param.name)}`;
            if (names.has(name)) name = `${name}At${index}`;
            names.add(name);
            const open = record.open === true;
            const optional = new Set(record.optional ?? []);
            out.push({
                operator,
                index,
                param: param.name,
                name,
                open,
                takesOff,
                command: false,
                fields: keys.map((key) => {
                    const { ty: inner, nullable } = nonNull(declared[key]);
                    return { key, rust: rustField(key), ty: inner, required: !open && !optional.has(key), nullable };
                }),
            });
        });
    }
    return out;
}

function str(text: string): string {
    return JSON.stringify(text);
}

function structOf(r: Reader): string {
    const lines: string[] = [];
    lines.push(r.command
        ? `/// The \`${r.param}\` command of \`${r.operator}\`'s list (operand ${r.index + 1})${r.open ? ', open: an undeclared field is passed over' : ''}.`
        : `/// The \`${r.param}\` record of \`${r.operator}\` (operand ${r.index + 1})${r.open ? ', open: an undeclared field is passed over' : ''}.`);
    lines.push('#[derive(Debug, Clone, PartialEq)]');
    lines.push(`pub struct ${r.name} {`);
    for (const f of r.fields) {
        const { rust, any } = reader(f.ty);
        lines.push(`    pub ${f.rust}: ${f.required && (any || !f.nullable) ? rust : `Option<${rust}>`},`);
    }
    lines.push('}');
    lines.push('');
    lines.push(`impl ${r.name} {`);
    lines.push(`    pub const OPERATOR: &'static str = ${str(r.operator)};`);
    lines.push(`    pub const FIELDS: &'static [&'static str] = &[${r.fields.map((f) => str(f.key)).join(', ')}];`);
    lines.push('');
    lines.push('    pub fn read(value: Option<&Value>) -> Result<Self, OptionError> {');
    lines.push('        let empty = ValueMap::default();');
    lines.push('        let fields = match value {');
    lines.push('            None | Some(Value::Null) => &empty,');
    lines.push(`            Some(value) => value.as_object().ok_or(OptionError::NotRecord { operator: Self::OPERATOR, param: ${str(r.param)} })?,`);
    lines.push('        };');
    if (!r.open) {
        const taken = r.takesOff ? ` && !TAKEN_OFF.contains(&key.as_str())` : '';
        lines.push(`        if let Some(key) = fields.keys().find(|key| !Self::FIELDS.contains(&key.as_str())${taken}) {`);
        lines.push('            return Err(OptionError::Unknown { operator: Self::OPERATOR, field: key.as_str().to_string() });');
        lines.push('        }');
    }
    for (const f of r.fields) {
        const { read, any } = reader(f.ty);
        const expected = str(phrase(f.ty) + (f.nullable ? ' or null' : ''));
        const mismatch = `OptionError::Mismatch { operator: Self::OPERATOR, field: ${str(f.key)}, expected: ${expected} }`;
        const missing = `OptionError::Missing { operator: Self::OPERATOR, field: ${str(f.key)}, expected: ${expected} }`;
        const local = f.rust.startsWith('r#') ? f.rust.slice(2) + '_' : f.rust;
        lines.push(`        let ${local} = match fields.get(${str(f.key)}) {`);
        const value = any ? 'v.clone()' : `${read}.ok_or(${mismatch})?`;
        if (any) {
            lines.push(f.required ? `            None => return Err(${missing}),` : '            None => None,');
            lines.push(`            Some(v) => ${f.required ? value : `Some(${value})`},`);
        } else if (f.required && f.nullable) {
            lines.push(`            None => return Err(${missing}),`);
            lines.push('            Some(Value::Null) => None,');
            lines.push(`            Some(v) => Some(${value}),`);
        } else if (f.required) {
            lines.push(`            None | Some(Value::Null) => return Err(${missing}),`);
            lines.push(`            Some(v) => ${value},`);
        } else {
            lines.push('            None | Some(Value::Null) => None,');
            lines.push(`            Some(v) => Some(${value}),`);
        }
        lines.push('        };');
    }
    lines.push(`        Ok(Self { ${r.fields.map((f) => (f.rust.startsWith('r#') ? `${f.rust}: ${f.rust.slice(2)}_` : f.rust)).join(', ')} })`);
    lines.push('    }');
    lines.push('');
    lines.push('    /// [`Self::FIELDS`], held to the struct by an exhaustive destructuring: adding or dropping a field without it does not compile.');
    lines.push('    pub fn field_names(&self) -> &\'static [&\'static str] {');
    lines.push(`        let Self { ${r.fields.map((f) => `${f.rust}: _`).join(', ')} } = self;`);
    lines.push('        Self::FIELDS');
    lines.push('    }');
    lines.push('}');
    return lines.join('\n');
}

const PREAMBLE = `// generated by packages/almadar-std/scripts/operator-options.ts (pnpm --filter @almadar/std run generate:operators); do not edit
//! Typed option readers of the \`program/*\`, \`kernel/*\` and \`behavior/*\` operators, one per record parameter of the
//! operator table (K6-3). A reader refuses a value that is not a record, an undeclared field of a closed record, a
//! missing required field and a field of the wrong type, naming the operator and the field.
#![allow(clippy::all)]
#[cfg(not(feature = "std"))]
use std::prelude::v1::*;

use crate::value::{Value, ValueMap};
use std::fmt;

/// Why an operator's options record was refused.
#[derive(Debug, Clone, PartialEq)]
pub enum OptionError {
    NotRecord { operator: &'static str, param: &'static str },
    Unknown { operator: &'static str, field: String },
    Missing { operator: &'static str, field: &'static str, expected: &'static str },
    Mismatch { operator: &'static str, field: &'static str, expected: &'static str },
}

impl OptionError {
    pub fn operator(&self) -> &'static str {
        match self {
            OptionError::NotRecord { operator, .. }
            | OptionError::Unknown { operator, .. }
            | OptionError::Missing { operator, .. }
            | OptionError::Mismatch { operator, .. } => *operator,
        }
    }

    /// The field refused; \`None\` when the whole value is not a record.
    pub fn field(&self) -> Option<&str> {
        match self {
            OptionError::NotRecord { .. } => None,
            OptionError::Unknown { field, .. } => Some(field.as_str()),
            OptionError::Missing { field, .. } | OptionError::Mismatch { field, .. } => Some(*field),
        }
    }
}

impl fmt::Display for OptionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            OptionError::NotRecord { operator, param } => write!(f, "{operator}: {param} must be an object"),
            OptionError::Unknown { operator, field } => write!(f, "{operator}: unsupported option \\"{field}\\""),
            OptionError::Missing { operator, field, expected } => write!(f, "{operator}: \`{field}\` is missing; it is {expected}"),
            OptionError::Mismatch { operator, field, expected } => write!(f, "{operator}: \`{field}\` is {expected}"),
        }
    }
}

/// One generated reader: its operator, the operand it reads, its fields and whether the record is open.
pub struct ReaderEntry {
    pub operator: &'static str,
    pub operand: usize,
    pub fields: &'static [&'static str],
    pub open: bool,
}
`;

/** The generated Rust source of every option reader of the table's \`program/*\`, \`kernel/*\` and \`behavior/*\` operators. */
export function operatorOptionsRust(operators: Record<string, CanonicalOperatorEntry>): string {
    const readers = readersOf(operators);
    const entries = readers
        .filter((r) => !r.command)
        .map((r) => `    ReaderEntry { operator: ${r.name}::OPERATOR, operand: ${r.index}, fields: ${r.name}::FIELDS, open: ${r.open} },`)
        .join('\n');
    const takenOff = readers.some((r) => !r.open && r.takesOff)
        ? `/// The fields the step takes off an effect's options record before the operator reads it.\nconst TAKEN_OFF: &[&str] = &[${TAKEN_OFF.map(str).join(', ')}];\n`
        : '';
    return [
        PREAMBLE + takenOff,
        '/// Every generated reader, for the test that holds them to the installed table.',
        `pub const READERS: &[ReaderEntry] = &[\n${entries}\n];`,
        '',
        readers.map(structOf).join('\n\n'),
        '',
    ].join('\n');
}
