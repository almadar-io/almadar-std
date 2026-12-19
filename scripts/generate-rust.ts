#!/usr/bin/env npx tsx
/**
 * Generate `canonical-operators.json` from STD_OPERATORS, preserving curated docs fields.
 * The Rust `canonical_operators.rs` is pattern-sync's (`rust` step), generated from this JSON.
 *
 * Usage: pnpm --filter @almadar/std run generate:operators
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STD_OPERATORS_BY_MODULE } from '../registry.js';
import { canonicalOperatorTable, type CanonicalOperatorEntry } from './canonical-table.js';
import { operatorOptionsRust, OPERATOR_OPTIONS_RUST_PATH } from './operator-options.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STD_ROOT = resolve(__dirname, '..');
const JSON_OUT = join(STD_ROOT, 'canonical-operators.json');
const OPTIONS_RUST_OUT = resolve(STD_ROOT, '../..', OPERATOR_OPTIONS_RUST_PATH);

interface ExistingCanonicalFile {
    operators?: Record<string, CanonicalOperatorEntry>;
}

function readExistingOperators(): Record<string, CanonicalOperatorEntry> {
    if (!existsSync(JSON_OUT)) return {};
    try {
        const parsed = JSON.parse(readFileSync(JSON_OUT, 'utf8')) as ExistingCanonicalFile;
        return parsed.operators ?? {};
    } catch {
        return {};
    }
}

interface OpIdLock {
    next: number;
    ids: Record<string, number>;
}

const LOCK_OUT = join(STD_ROOT, 'opid-lock.json');

function readLock(): OpIdLock {
    if (!existsSync(LOCK_OUT)) return { next: 1, ids: {} };
    return JSON.parse(readFileSync(LOCK_OUT, 'utf8')) as OpIdLock;
}

function writeCanonicalJson(): number {
    const lock = readLock();
    const schema = canonicalOperatorTable(readExistingOperators(), new Date().toISOString(), lock.ids, lock.next);
    const ids = { ...lock.ids };
    for (const [name, entry] of Object.entries(schema.operators)) ids[name] = entry.opId;
    writeFileSync(LOCK_OUT, JSON.stringify({ next: schema.opIdNext, ids }, null, 2) + '\n');
    mkdirSync(dirname(JSON_OUT), { recursive: true });
    writeFileSync(JSON_OUT, JSON.stringify(schema, null, 2) + '\n');
    mkdirSync(dirname(OPTIONS_RUST_OUT), { recursive: true });
    writeFileSync(OPTIONS_RUST_OUT, operatorOptionsRust(schema.operators));
    return Object.keys(schema.operators).length;
}

// ============================================================================
// Entrypoint
// ============================================================================

const jsonCount = writeCanonicalJson();
console.log(`✓ wrote ${JSON_OUT} (${jsonCount} operators)`);
console.log(`✓ wrote ${OPTIONS_RUST_OUT}`);

const byModule: Record<string, number> = {};
for (const [mod, ops] of Object.entries(STD_OPERATORS_BY_MODULE)) {
    byModule[mod] = Object.keys(ops).length;
}
console.error('\n=== Operators by module ===');
for (const [mod, count] of Object.entries(byModule).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.error(`  ${mod.padEnd(14)}: ${count}`);
}
