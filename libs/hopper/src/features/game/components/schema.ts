import { Schema } from 'effect';

export const mutableNumber = Schema.mutableKey(Schema.Finite);
export const mutableBoolean = Schema.mutableKey(Schema.Boolean);
export const optional = <S extends Schema.Constraint>(schema: S) => Schema.mutableKey(Schema.optional(schema));
export const table = <S extends Schema.Constraint>(value: S) => Schema.mutableKey(Schema.Record(Schema.String, value));
export const ids = Schema.mutableKey(Schema.mutable(Schema.Array(Schema.Finite)));
export const tag = Schema.Literal(true);

export const Entity = Schema.Finite;
export type Entity = typeof Entity.Type;
