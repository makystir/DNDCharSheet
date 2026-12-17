import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENTITY_KINDS, PACK_FORMAT, PACK_LIMITS, PACK_PLACE_KINDS } from '../dm-pack';
import { buildPackSchema, packSchemaText } from '../dm-pack-schema';

const schemaPath = join(process.cwd(), 'src', 'data', 'dm-pack.schema.json');

describe('dm-pack.schema.json', () => {
  it('equals the schema generated from the field spec (UPDATE_PACK_SCHEMA=1 rewrites the file)', () => {
    if (process.env.UPDATE_PACK_SCHEMA === '1') writeFileSync(schemaPath, packSchemaText(), 'utf8');
    // Git may check the file out with CRLF line endings on Windows.
    expect(readFileSync(schemaPath, 'utf8').replace(/\r\n/g, '\n')).toBe(packSchemaText());
  });

  it('describes the document, every entity list and the limits', () => {
    const schema = buildPackSchema() as {
      $schema: string;
      required: string[];
      properties: Record<string, { items?: { properties: Record<string, Record<string, unknown>>; required?: string[] }; maxItems?: number; const?: string }>;
    };
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.required).toEqual(['format', 'version']);
    expect(schema.properties.format?.const).toBe(PACK_FORMAT);
    for (const k of ENTITY_KINDS) {
      expect(schema.properties[k]?.maxItems, k).toBe(PACK_LIMITS.maxEntities);
      expect(schema.properties[k]?.items?.required, k).toContain('id');
    }
    const place = schema.properties.places?.items?.properties;
    expect(place?.kind?.enum).toEqual([...PACK_PLACE_KINDS, 'kingdom']);
    expect(place?.description?.maxLength).toBe(PACK_LIMITS.bodyMax);
    expect(place?.id?.pattern).toBe('^[a-z0-9][a-z0-9_-]{0,63}$');
  });
});
