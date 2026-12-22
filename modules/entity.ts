/**
 * Entity Module - the program's declared entities
 *
 * `(entity/relations "Task")` reads the relation fields the program declares on an entity. A name that is no
 * declared entity is an error, never an empty list. Compose-time entity renames reach the literal, so an atom
 * that names its own entity gets the entity it is rebound to.
 *
 * @packageDocumentation
 */

import type { StdOperatorMeta } from '../types.js';
import { STRING, list, nullable, shape } from '../signature.js';

export const ENTITY_OPERATORS: Record<string, StdOperatorMeta> = {
  'entity/relations': {
    module: 'entity',
    category: 'std-entity',
    evaluation: 'strict',
    minArity: 1,
    maxArity: 1,
    description: "The relation fields a declared entity has, in declaration order: { field, entity (the entity it points at), cardinality (one, many, many-to-one, one-to-many or many-to-many; one when none is declared), display (the field of the target its rows are shown by, null when none is declared) }. Fails when the name is no declared entity",
    hasSideEffects: false,
    failable: { unlessLiteral: [0] },
    returnType: list(shape({ field: STRING, entity: STRING, cardinality: STRING, display: nullable(STRING) })),
    params: [
      { name: 'entity', type: STRING, description: 'The name of a declared entity' },
    ],
    example: '["entity/relations", "Task"] // => [{ "field": "assignee", "entity": "Staff", "cardinality": "one", "display": "name" }]',
  },
};

export function getEntityOperators(): string[] {
  return Object.keys(ENTITY_OPERATORS);
}
