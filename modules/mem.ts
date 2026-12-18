/**
 * Mem Module - the `mem/` kernel-owned memory asks (EXEC-METAL-1..4): arenas, blocks and borrows are sealed handles the
 * kernel holds, so no host is asked. Grant: `mem: { "arena:<maxBytes>": [create, free] }`.
 *
 * @packageDocumentation
 */

import type { OperatorTypeRef, OsGrantNeed, StdOperatorMeta } from '../types.js';
import { arg, osEffect } from './os-common.js';
import { BOOLEAN, BYTES, ENDIAN, INT, STRING, UINT_WIDTH, list, lit, nullable, openShape, shape, union } from '../signature.js';

const ARENA: OperatorTypeRef = 'Arena';
const BLOCK: OperatorTypeRef = 'Block';
const BORROW: OperatorTypeRef = 'Borrow';

const REF: OperatorTypeRef = shape({ ref: INT });
const MEM_COMMAND: OperatorTypeRef = union(
  shape({ 'arena-new': shape({ kind: union(lit('bump'), lit('stack'), lit('shared')), capacity: INT }) }),
  shape({ 'arena-drop': shape({ arena: union(ARENA, REF) }) }),
  shape({ alloc: shape({ arena: union(ARENA, REF), length: INT, align: INT }) }),
  shape({ free: shape({ block: union(BLOCK, REF) }) }),
  shape({ borrow: shape({ block: union(BLOCK, REF), mode: union(lit('shared'), lit('exclusive')) }) }),
  shape({ release: shape({ borrow: union(BORROW, REF) }) }),
  shape({ write: shape({ borrow: union(BORROW, REF), offset: INT, data: BYTES }) }),
  shape({ freeze: shape({ block: union(BLOCK, REF) }) }),
  shape({ 'atomic-load': shape({ block: union(BLOCK, REF), offset: INT }) }),
  shape({ 'atomic-store': shape({ block: union(BLOCK, REF), offset: INT, value: INT }) }),
  shape({ 'atomic-add': shape({ block: union(BLOCK, REF), offset: INT, delta: INT }) }),
  shape({ 'atomic-cas': shape({ block: union(BLOCK, REF), offset: INT, expected: INT, new: INT }) }),
);
const MEM_RESULT: OperatorTypeRef = union(
  shape({ ok: nullable(union(shape({ arena: ARENA }), shape({ block: BLOCK }), shape({ borrow: BORROW }), shape({ value: INT, swapped: BOOLEAN }), shape({ value: INT }))) }),
  shape({ error: shape({ kind: STRING, message: STRING }) }),
  shape({ skipped: INT }),
);

type MemParam = NonNullable<StdOperatorMeta['params']>[number];

function memEffect(def: { answer: OperatorTypeRef; grant?: OsGrantNeed[]; description: string; params: MemParam[]; example: string }): StdOperatorMeta {
  return {
    ...osEffect({ answer: def.answer, grant: def.grant ?? [], description: def.description, params: def.params, example: def.example }),
    module: 'mem',
    category: 'std-mem',
    runsOn: 'any',
    host: 'kernel',
  };
}

function memPure(def: { description: string; params: MemParam[]; returnType: OperatorTypeRef; example: string }): StdOperatorMeta {
  return {
    module: 'mem',
    category: 'std-mem-read',
    evaluation: 'strict',
    minArity: def.params.length,
    maxArity: def.params.length,
    description: def.description,
    hasSideEffects: false,
    returnType: def.returnType,
    params: def.params,
    example: def.example,
  };
}

export const MEM_OPERATORS: Record<string, StdOperatorMeta> = {
  'mem/submit': memEffect({
    answer: shape({ results: list(MEM_RESULT), failed: nullable(INT) }),
    grant: [{ kind: 'mem', access: 'create', commands: 0 }],
    description:
      'Run a command list over the mem/ ops as one ask: one completion after the last command and one journal entry. commands is a list of records, each with exactly one key naming a single-step op and carrying its arguments by name: arena-new { kind, capacity }, arena-drop { arena }, alloc { arena, length, align }, free { block }, borrow { block, mode }, release { borrow }, write { borrow, offset, data }, freeze { block }, atomic-load { block, offset }, atomic-store { block, offset, value }, atomic-add { block, offset, delta }, atomic-cas { block, offset, expected, new }. Each command runs the code path of its single-step op. A handle an earlier command of the list made is named by that command\'s index, { ref: 0 }. The grant is derived from a literal list: an arena-new entry needs create (its kind and capacity written out), an arena-drop entry free, an atomic entry atomic, other entries nothing; a list that is not literal is checked at run time. A failing command stops the list: the borrows the list took and still holds are released, the commands after it answer { skipped: <failing index> }, and failed names the failing index; what the earlier commands did stays. Success payload: { results, failed } (results holds, in list order, { ok: <that op\'s payload> }, { error: { kind, message } } or { skipped }; failed is null when every command ran). Failure kind: invalid (commands is not a list), denied is reported per command inside results.',
    params: [arg('commands', list(MEM_COMMAND), 'The commands, each a record with exactly one key naming a mem op')],
    example: '["mem/submit", [{ "arena-new": { "kind": "bump", "capacity": 4096 } }, { "alloc": { "arena": { "ref": 0 }, "length": 256, "align": 8 } }, { "borrow": { "block": { "ref": 1 }, "mode": "exclusive" } }, { "write": { "borrow": { "ref": 2 }, "offset": 0, "data": "@payload.data" } }, { "release": { "borrow": { "ref": 2 } } }], { "emit": { "success": "SUBMITTED", "failure": "MEM_FAILED" } }]',
  }),
  'mem/read': memPure({
    description: 'Read length bytes at offset from a live borrow (shared or exclusive) and answer bytes. A closed borrow or a range outside the block is an evaluation error (EXEC-METAL-3).',
    params: [arg('borrow', BORROW, 'A live borrow of the block'), arg('offset', INT, 'Byte offset inside the block'), arg('length', INT, 'Number of bytes to read')],
    returnType: BYTES,
    example: '["mem/read", "@entity.borrow", 0, 16] // => bytes',
  }),
  'mem/read-uint': memPure({
    description: 'Read an unsigned integer of width bytes (1, 2, 4 or 8) at offset from a live borrow; endian is "be" (big-endian) or "le" (little-endian). A closed borrow, a range outside the block or a bad width is an evaluation error.',
    params: [arg('borrow', BORROW, 'A live borrow of the block'), arg('offset', INT, 'Byte offset inside the block'), arg('width', UINT_WIDTH, 'Integer width in bytes: 1, 2, 4 or 8'), arg('endian', ENDIAN, 'Byte order: "be" or "le"')],
    returnType: INT,
    example: '["mem/read-uint", "@entity.borrow", 0, 4, "le"] // => int',
  }),
  'mem/read-int': memPure({
    description: 'Read a signed (two complement) integer of width bytes (1, 2, 4 or 8) at offset from a live borrow, sign-extended from its top bit; endian is "be" (big-endian) or "le" (little-endian). A closed borrow, a range outside the block or a bad width is an evaluation error.',
    params: [arg('borrow', BORROW, 'A live borrow of the block'), arg('offset', INT, 'Byte offset inside the block'), arg('width', UINT_WIDTH, 'Integer width in bytes: 1, 2, 4 or 8'), arg('endian', ENDIAN, 'Byte order: "be" or "le"')],
    returnType: INT,
    example: '["mem/read-int", "@entity.borrow", 0, 2, "le"] // => int',
  }),
  'mem/length': memPure({
    description: 'The length in bytes of a Block, or of the block a Borrow covers. A handle that is not live is an evaluation error.',
    params: [arg('handle', union(BLOCK, BORROW), 'A Block or Borrow handle')],
    returnType: INT,
    example: '["mem/length", "@entity.block"] // => int',
  }),
};
