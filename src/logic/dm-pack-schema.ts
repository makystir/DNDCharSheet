/**
 * Generates the JSON Schema (draft 2020-12) for a campaign pack from the validator's field spec, so the
 * schema, the validator and the documents cannot drift. The committed copy is `src/data/dm-pack.schema.json`;
 * a test fails when it differs from `buildPackSchema()` (regenerate with UPDATE_PACK_SCHEMA=1).
 */
import {
  ENTITY_KINDS,
  ENTITY_SPECS,
  ID_PATTERN,
  PACK_FORMAT,
  PACK_HEADER_SPEC,
  PACK_LIMITS,
  PACK_SUPPORTED_VERSIONS,
  type FieldSpec,
  type ObjectSpec,
} from './dm-pack';
import { PRICE_PATTERN } from './dm-menu';

type Json = Record<string, unknown>;

function describe(spec: FieldSpec, extra: string[] = []): { description?: string } {
  const parts = [spec.doc, ...extra].filter((x): x is string => x !== undefined && x !== '');
  return parts.length > 0 ? { description: parts.join(' ') } : {};
}

function fieldSchema(spec: FieldSpec): Json {
  switch (spec.kind) {
    case 'string':
      return {
        type: spec.allowNumber ? ['string', 'number'] : 'string',
        ...(spec.required ? { minLength: 1 } : {}),
        maxLength: spec.max,
        ...(spec.price ? { pattern: PRICE_PATTERN } : {}),
        ...describe(spec, spec.multiline ? [] : ['Single line.']),
      };
    case 'integer':
      return { type: 'integer', minimum: spec.min, maximum: spec.max, ...(spec.default !== undefined ? { default: spec.default } : {}), ...describe(spec) };
    case 'enum':
      return {
        type: 'string',
        enum: [...spec.values, ...Object.keys(spec.aliases ?? {})],
        ...(spec.default !== undefined ? { default: spec.default } : {}),
        ...describe(
          spec,
          Object.entries(spec.aliases ?? {}).map(([from, to]) => `"${from}" is accepted and means "${to}".`),
        ),
      };
    case 'boolean':
      return { type: 'boolean', ...describe(spec) };
    case 'stringArray':
      return {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: spec.maxLength },
        maxItems: spec.maxItems,
        ...describe(spec),
      };
    case 'id':
      return { type: 'string', pattern: ID_PATTERN, maxLength: PACK_LIMITS.idMax, ...describe(spec) };
    case 'ref':
      return {
        type: 'string',
        maxLength: PACK_LIMITS.idMax,
        ...describe(spec, [`Points at: ${spec.targets.join(' or ')}.`]),
      };
    case 'refArray':
      return {
        type: 'array',
        items: { type: 'string', maxLength: PACK_LIMITS.idMax },
        maxItems: spec.maxItems,
        ...describe(spec, [`Points at: ${spec.targets.join(' or ')}.`]),
      };
    case 'enumArray':
      return { type: 'array', items: { type: 'string', enum: [...spec.values] }, uniqueItems: true, maxItems: spec.values.length, ...describe(spec) };
    case 'array':
      return { type: 'array', items: objectSchema(spec.item), maxItems: spec.max, ...describe(spec) };
    case 'object':
      return objectSchema(spec);
  }
}

function objectSchema(spec: ObjectSpec): Json {
  const properties: Json = {};
  const required: string[] = [];
  for (const [key, f] of Object.entries(spec.fields)) {
    properties[key] = fieldSchema(f);
    if (f.required) required.push(key);
  }
  const notes: string[] = [];
  if (spec.exclusive) {
    notes.push(`${spec.exclusiveRequired ? 'Give exactly one' : 'Give at most one'} of: ${spec.exclusive.join(', ')}.`);
  }
  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
    ...(spec.atLeastOne ? { anyOf: spec.atLeastOne.map((k) => ({ required: [k] })) } : {}),
    ...(spec.exclusiveRequired && spec.exclusive ? { oneOf: spec.exclusive.map((k) => ({ required: [k] })) } : {}),
    additionalProperties: false,
    ...describe(spec, notes),
  };
}

/** The JSON Schema for a campaign pack. */
export function buildPackSchema(): Json {
  const header = objectSchema(PACK_HEADER_SPEC) as { properties: Json; required?: string[] };
  const properties: Json = {
    $schema: { type: 'string', description: 'Optional. Ignored by the app.' },
    ...header.properties,
    format: { const: PACK_FORMAT, description: `Always "${PACK_FORMAT}".` },
    version: { enum: [...PACK_SUPPORTED_VERSIONS], description: 'Format version.' },
  };
  for (const kind of ENTITY_KINDS) {
    properties[kind] = { type: 'array', items: objectSchema(ENTITY_SPECS[kind]), maxItems: PACK_LIMITS.maxEntities };
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'D&D campaign pack',
    description: `At most ${PACK_LIMITS.maxEntities} entities in total and ${PACK_LIMITS.maxChars} characters of text. Ids are unique across the whole pack. Text is plain text only.`,
    type: 'object',
    properties,
    required: header.required ?? ['format', 'version'],
    additionalProperties: false,
  };
}

/** The committed file's exact text. */
export function packSchemaText(): string {
  return `${JSON.stringify(buildPackSchema(), null, 2)}\n`;
}
