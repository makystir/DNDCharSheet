/**
 * Campaign pack format 1.1, Group 1: place kinds, tags, aliases, mobile places, room templates and NPC memberships.
 * Everything here is the DM's own bookkeeping, so no rulebook applies.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DmCampaign, DmData, DmNote } from '../../types/dm';
import { cloneCampaign, createCampaign, emptyDmData } from '../dm-campaign';
import { generateNpc, savePlaceWithOwner } from '../dm-generators';
import {
  canonicalPlaceKind,
  deleteNote,
  deleteNoteMessage,
  membershipsOf,
  peopleHere,
  placeTags,
  placesOfNpc,
  restoreNote,
  retitleNote,
  saveNote,
  searchJournal,
} from '../dm-journal';
import {
  MEMBERSHIP_ROLES,
  PACK_LIMITS,
  PACK_PLACE_KINDS,
  PACK_SUPPORTED_VERSIONS,
  PACK_VERSION,
  PLACE_KIND_INFO,
  PLACE_KINDS,
  MEMBERSHIP_ROLE_INFO,
  normaliseTag,
  placeKindLabel,
  readPack,
  validatePack,
  type PackFile,
  type PackPlace,
} from '../dm-pack';
import { applyPackPlan, duplicatesOf, planPackImport, setAllDuplicates, type PackPlan } from '../dm-pack-import';
import { exportCampaignPack } from '../dm-pack-export';
import { buildPackSchema } from '../dm-pack-schema';
import { sanitizeDmData } from '../dm-sanitize';
import { createSeededRng } from '../random';

const NOW = 1_700_000_000_000;
const ids = (prefix: string) => {
  let n = 0;
  return () => `${prefix}-${++n}`;
};
const base = { format: 'dnd-campaign-pack', version: 1.1 };

function ok(raw: unknown) {
  const r = validatePack(raw);
  if (!r.ok) throw new Error(r.error);
  return r;
}

type MiniPlace = Omit<PackPlace, 'kind'> & { kind?: PackPlace['kind'] };

function mini(extra: Omit<Partial<PackFile>, 'places'> & { places?: MiniPlace[] } = {}): PackFile {
  const places = (extra.places ?? []).map((p): PackPlace => ({ kind: 'other', ...p }));
  return {
    format: 'dnd-campaign-pack',
    version: 1.1,
    title: 'Mini',
    npcs: [],
    encounters: [],
    quests: [],
    factions: [],
    sessions: [],
    notes: [],
    monsters: [],
    tables: [],
    threads: [],
    routes: [],
    ...extra,
    places,
  };
}

function withCampaign(): { data: DmData; id: string } {
  return { data: createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: NOW }), id: 'c1' };
}

function plan(data: DmData, id: string | null, pack: PackFile, prefix = 'p'): PackPlan {
  return planPackImport(data, id, pack, { newId: ids(prefix), now: NOW });
}

function apply(data: DmData, p: PackPlan, prefix = 'a') {
  const r = applyPackPlan(data, p, { newId: ids(prefix), now: NOW });
  if (!r.ok) throw new Error(r.error);
  return r;
}

const journalOf = (d: DmData, id = 'c1'): DmNote[] => (d.campaigns.find((c) => c.id === id) as DmCampaign).journal;
const byTitle = (d: DmData, title: string, id = 'c1'): DmNote => journalOf(d, id).find((n) => n.title === title) as DmNote;

function note(id: string, kind: DmNote['kind'], title: string, extra: Partial<DmNote> = {}): DmNote {
  return { id, kind, title, body: '', status: 'open', sessionNumber: null, createdAt: NOW, updatedAt: NOW, ...extra };
}

/** A full 1.1 pack: an inn with a keyed cellar, a mobile camp and an NPC with two memberships. */
function fullPack(): PackFile {
  return mini({
    places: [
      { id: 'saltmarsh', name: 'Saltmarsh', kind: 'village', tags: ['fishing'] },
      {
        id: 'anchor',
        name: 'The Rusty Anchor',
        kind: 'inn',
        parentId: 'saltmarsh',
        aliases: ['The Anchor'],
        tags: ['alehouse', 'waystation'],
        description: 'The only inn. See [[id:cellar]].',
      },
      {
        id: 'cellar',
        name: 'The cellar',
        kind: 'area',
        parentId: 'anchor',
        roomTemplate: { readAloud: 'Barrels.', dmReality: 'A tunnel to [[id:saltmarsh]].', interactables: 'A ring.', threats: 'Smugglers.' },
      },
      { id: 'wagon', name: "The pedlar's wagon", kind: 'camp', mobile: true, availability: 'appears from day 2' },
    ],
    npcs: [
      {
        id: 'marta',
        name: 'Marta Voss',
        role: 'Innkeeper',
        aliases: ['Old Marta'],
        placeId: 'saltmarsh',
        memberships: [
          { placeId: 'anchor', role: 'owner' },
          { placeId: 'cellar', role: 'tender', roleLabel: 'Keeps the key', when: 'from day 3' },
        ],
      },
    ],
  });
}

describe('format 1.1: reading a pack', () => {
  it('reads version 1 and 1.1 and still rejects other versions', () => {
    expect(PACK_VERSION).toBe(1.1);
    expect(PACK_SUPPORTED_VERSIONS).toEqual([1, 1.1]);
    expect(validatePack({ ...base, version: 1 }).ok).toBe(true);
    const r = validatePack({ ...base, version: 1.1 });
    expect(r.ok && r.pack.version).toBe(1.1);
    expect(validatePack({ ...base, version: 1.2 }).ok).toBe(false);
    expect(validatePack({ ...base, version: 2 }).ok).toBe(false);
  });

  it('keeps a version 1 pack exactly as before: no new fields appear', () => {
    const v1 = {
      format: 'dnd-campaign-pack',
      version: 1,
      title: 'Old',
      places: [
        { id: 'a', name: 'A', kind: 'building', parentId: 'k' },
        { id: 'k', name: 'K', kind: 'kingdom' },
      ],
      npcs: [{ id: 'n', name: 'N', role: 'Guard', placeId: 'a' }],
    };
    const r = ok(v1);
    expect(r.issues).toEqual([]);
    expect(r.pack.version).toBe(1);
    expect(r.pack.places[0]).toEqual({ id: 'a', name: 'A', kind: 'building', parentId: 'k' });
    expect(r.pack.npcs[0]).toEqual({ id: 'n', name: 'N', role: 'Guard', placeId: 'a' });
  });

  it('accepts every place kind and maps kingdom to realm without a warning', () => {
    for (const kind of PACK_PLACE_KINDS) {
      const r = ok({ ...base, places: [{ id: 'p', name: 'P', kind }] });
      expect(r.issues, kind).toEqual([]);
      expect(r.pack.places[0]?.kind).toBe(kind);
    }
    for (const k of ['kingdom', 'Kingdom', ' KINGDOM ']) {
      const r = ok({ ...base, places: [{ id: 'p', name: 'P', kind: k }] });
      expect(r.issues).toEqual([]);
      expect(r.pack.places[0]?.kind).toBe('realm');
    }
    expect(PACK_PLACE_KINDS).not.toContain('kingdom');
    for (const added of ['continent', 'realm', 'inn', 'shop', 'temple', 'observatory', 'burialGround', 'camp', 'area', 'bodyOfWater']) {
      expect(PACK_PLACE_KINDS).toContain(added);
    }
    expect(PACK_PLACE_KINDS).not.toContain('plane');
    const bad = ok({ ...base, places: [{ id: 'p', name: 'P', kind: 'plane' }] });
    expect(bad.pack.places[0]?.kind).toBe('other');
    expect(bad.issues.some((i) => i.path === 'places[0].kind')).toBe(true);
  });

  it('has a label and a full description for every kind and role', () => {
    for (const k of PLACE_KINDS) {
      expect(PLACE_KIND_INFO[k].label, k).not.toBe('');
      expect(PLACE_KIND_INFO[k].description.length, k).toBeGreaterThan(20);
    }
    for (const r of MEMBERSHIP_ROLES) {
      expect(MEMBERSHIP_ROLE_INFO[r].label).not.toBe('');
      expect(MEMBERSHIP_ROLE_INFO[r].description.length).toBeGreaterThan(20);
    }
    expect(placeKindLabel('kingdom')).toBe('Realm');
    expect(placeKindLabel('realm')).toBe('Realm');
    expect(placeKindLabel(undefined)).toBe('');
  });

  it('normalises tags: lower case, single spaces, no brackets, no repeats, limited', () => {
    expect(normaliseTag('  Thin   PLACE ')).toBe('thin place');
    expect(normaliseTag('[x]<b>')).toBe('x b');
    const r = ok({ ...base, places: [{ id: 'p', name: 'P', tags: ['Smith', 'smith', ' SMITH ', 'Thin  Place', '', 5, '<script>x</script>y', 'a'.repeat(50)] }] });
    const tags = r.pack.places[0]?.tags ?? [];
    expect(tags.slice(0, 2)).toEqual(['smith', 'thin place']);
    expect(tags.some((t) => t.includes('<') || t.includes('script'))).toBe(false);
    expect(tags.every((t) => t.length <= PACK_LIMITS.tagMax)).toBe(true);
    expect(r.issues.some((i) => i.path === 'places[0].tags[6]' || i.path === 'places[0].tags[7]')).toBe(true);
    const many = Array.from({ length: 20 }, (_v, i) => `tag ${i}`);
    const capped = ok({ ...base, places: [{ id: 'p', name: 'P', tags: many }] });
    expect(capped.pack.places[0]?.tags).toHaveLength(PACK_LIMITS.tagsMax);
    expect(capped.issues.length).toBeGreaterThan(0);
    expect(ok({ ...base, places: [{ id: 'p', name: 'P', tags: [] }] }).pack.places[0]).not.toHaveProperty('tags');
    expect(ok({ ...base, places: [{ id: 'p', name: 'P', tags: 'smith' }] }).issues[0]?.severity).toBe('warning');
  });

  it('keeps aliases in their case, de-duplicated, up to 10 of 60 characters', () => {
    const r = ok({
      ...base,
      places: [{ id: 'p', name: 'P', aliases: ['Old Name', 'old name', 'The <b>Anchor</b>', 'x'.repeat(80)] }],
      npcs: [{ id: 'n', name: 'N', aliases: Array.from({ length: 14 }, (_v, i) => `Alias ${i}`) }],
    });
    expect(r.pack.places[0]?.aliases?.slice(0, 2)).toEqual(['Old Name', 'The Anchor']);
    expect(r.pack.places[0]?.aliases?.[2]?.length).toBe(PACK_LIMITS.aliasMax);
    expect(r.pack.npcs[0]?.aliases).toHaveLength(PACK_LIMITS.aliasesMax);
  });

  it('reads mobile, availability and the room template as plain text', () => {
    const r = ok({
      ...base,
      places: [
        {
          id: 'p',
          name: 'P',
          kind: 'area',
          mobile: true,
          availability: 'a'.repeat(200),
          roomTemplate: { readAloud: 'Dark <i>room</i>.', dmReality: 'See [[id:q]]', interactables: '', threats: 'x'.repeat(2500), extra: 1 },
        },
        { id: 'q', name: 'Q', mobile: 'yes', roomTemplate: {} },
      ],
    });
    const p = r.pack.places[0];
    expect(p?.mobile).toBe(true);
    expect(p?.availability).toHaveLength(PACK_LIMITS.availabilityMax);
    expect(p?.roomTemplate?.readAloud).toBe('Dark room.');
    expect(p?.roomTemplate?.interactables).toBeUndefined();
    expect(p?.roomTemplate?.threats).toHaveLength(PACK_LIMITS.roomFieldMax);
    expect(r.issues.some((i) => i.path === 'places[0].roomTemplate.extra')).toBe(true);
    const q = r.pack.places[1];
    expect(q).not.toHaveProperty('mobile');
    expect(q).not.toHaveProperty('roomTemplate');
    const bad = ok({ ...base, places: [{ id: 'p', name: 'P', roomTemplate: { dmReality: 'See [[id:nowhere]]' } }] });
    expect(bad.issues.some((i) => i.message.includes('nowhere'))).toBe(true);
  });

  it('reads memberships: role defaults to other, bad entries drop, texts are limited', () => {
    const r = ok({
      ...base,
      places: [{ id: 'a', name: 'A' }],
      npcs: [
        {
          id: 'n',
          name: 'N',
          memberships: [
            { placeId: 'a' },
            { placeId: 'a', role: 'Owner', roleLabel: 'r'.repeat(90), when: 'w'.repeat(200) },
            { placeId: 'a', role: 'wizard' },
            { role: 'owner' },
            'text',
            { placeId: 'missing', role: 'staff' },
            { placeId: 'a', role: 'owner', roleLabel: 'r'.repeat(90), when: 'w'.repeat(200) },
          ],
        },
      ],
    });
    const m = r.pack.npcs[0]?.memberships ?? [];
    expect(m[0]).toEqual({ placeId: 'a', role: 'other' });
    expect(m[1]?.role).toBe('owner');
    expect(m[1]?.roleLabel).toHaveLength(PACK_LIMITS.roleLabelMax);
    expect(m[1]?.when).toHaveLength(PACK_LIMITS.whenMax);
    // A bad role becomes other, and the same place, role, label and text twice is one membership.
    expect(m).toHaveLength(3);
    expect(m[2]).toEqual({ placeId: 'missing', role: 'staff' });
    expect(m.filter((x) => x.role === 'owner')).toHaveLength(1);
    expect(r.issues.some((i) => i.path === 'npcs[0].memberships[3]' && i.severity === 'error')).toBe(true);
    expect(r.issues.some((i) => i.path === 'npcs[0].memberships[5].placeId' && i.message.includes('not an id in this pack'))).toBe(true);
    const many = ok({
      ...base,
      places: [{ id: 'a', name: 'A' }],
      npcs: [{ id: 'n', name: 'N', memberships: Array.from({ length: 30 }, (_v, i) => ({ placeId: 'a', when: `day ${i}` })) }],
    });
    expect(many.pack.npcs[0]?.memberships).toHaveLength(PACK_LIMITS.membershipsMax);
    expect(ok({ ...base, npcs: [{ id: 'n', name: 'N', memberships: [] }] }).pack.npcs[0]).not.toHaveProperty('memberships');
  });

  it('warns when a membership points at something that is not a place', () => {
    const r = ok({ ...base, npcs: [{ id: 'n', name: 'N', memberships: [{ placeId: 'o' }] }, { id: 'o', name: 'O' }] });
    expect(r.issues.some((i) => i.path === 'npcs[0].memberships[0].placeId' && i.message.includes('expected places'))).toBe(true);
  });

  it('ignores prototype keys inside the new objects', () => {
    const r = readPack(
      '{"format":"dnd-campaign-pack","version":1.1,"places":[{"id":"a","name":"A","roomTemplate":{"__proto__":{"polluted":true},"readAloud":"x"}}],' +
        '"npcs":[{"id":"n","name":"N","memberships":[{"placeId":"a","constructor":{"x":1},"__proto__":{"polluted":true}}]}]}',
    );
    expect(r.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (!r.ok) return;
    expect(Object.keys(r.pack.npcs[0]?.memberships?.[0] ?? {}).sort()).toEqual(['placeId', 'role']);
    expect(Object.keys(r.pack.places[0]?.roomTemplate ?? {})).toEqual(['readAloud']);
  });
});

describe('format 1.1: JSON Schema', () => {
  it('describes the new fields, kinds and versions', () => {
    const schema = buildPackSchema() as { properties: Record<string, { enum?: unknown[]; items?: { properties: Record<string, { enum?: unknown[]; maxItems?: number; items?: { maxLength?: number; properties?: Record<string, unknown> } }> } }> };
    expect(schema.properties.version?.enum).toEqual([1, 1.1]);
    const place = schema.properties.places?.items?.properties;
    expect(place?.kind?.enum).toEqual(expect.arrayContaining(['kingdom', 'realm', 'inn', 'shop', 'area']));
    expect(place?.tags?.maxItems).toBe(PACK_LIMITS.tagsMax);
    expect(place?.tags?.items?.maxLength).toBe(PACK_LIMITS.tagMax);
    expect(place?.aliases?.maxItems).toBe(PACK_LIMITS.aliasesMax);
    expect(place).toHaveProperty('mobile');
    expect(place?.roomTemplate).toBeDefined();
    const npc = schema.properties.npcs?.items?.properties;
    expect(npc?.memberships?.maxItems).toBe(PACK_LIMITS.membershipsMax);
    expect(npc?.memberships?.items?.properties?.role).toMatchObject({ enum: [...MEMBERSHIP_ROLES] });
  });
});

describe('format 1.1: importing', () => {
  it('writes every new field to the notes and turns pack ids into note ids', () => {
    const { data, id } = withCampaign();
    const r = apply(data, plan(data, id, fullPack()));
    expect(r.summary.issues).toEqual([]);
    const anchor = byTitle(r.data, 'The Rusty Anchor');
    expect(anchor).toMatchObject({ placeKind: 'inn', tags: ['alehouse', 'waystation'], aliases: ['The Anchor'], parentId: byTitle(r.data, 'Saltmarsh').id });
    expect(anchor.body).toBe('The only inn. See [[The cellar]].');
    const cellar = byTitle(r.data, 'The cellar');
    expect(cellar.placeKind).toBe('area');
    expect(cellar.roomTemplate).toEqual({ readAloud: 'Barrels.', dmReality: 'A tunnel to [[Saltmarsh]].', interactables: 'A ring.', threats: 'Smugglers.' });
    expect(byTitle(r.data, "The pedlar's wagon")).toMatchObject({ mobile: true, availability: 'appears from day 2' });
    const marta = byTitle(r.data, 'Marta Voss');
    expect(marta.aliases).toEqual(['Old Marta']);
    expect(marta.memberships).toEqual([
      { placeId: anchor.id, role: 'owner' },
      { placeId: cellar.id, role: 'tender', roleLabel: 'Keeps the key', when: 'from day 3' },
    ]);
    // No other note carries the new fields.
    expect(byTitle(r.data, 'Saltmarsh').memberships).toBeUndefined();
    expect(marta.tags).toBeUndefined();
    expect(sanitizeDmData(JSON.parse(JSON.stringify(r.data))).campaigns[0]?.journal).toEqual(journalOf(r.data));
  });

  it('imports a version 1 pack exactly as before', () => {
    const { data, id } = withCampaign();
    const v1 = mini({
      version: 1,
      places: [
        { id: 'k', name: 'The Marches', kind: 'realm' },
        { id: 't', name: 'Town', kind: 'town', parentId: 'k' },
      ],
      npcs: [{ id: 'n', name: 'Guard Sam', role: 'Guard', placeId: 't' }],
    });
    const r = apply(data, plan(data, id, v1));
    const sam = byTitle(r.data, 'Guard Sam');
    expect(sam.placeId).toBe(byTitle(r.data, 'Town').id);
    expect(sam.memberships).toBeUndefined();
    expect(byTitle(r.data, 'Town')).not.toHaveProperty('tags');
    // placeId still shows the NPC under the town, with role "other" labelled with the NPC's role.
    const people = peopleHere(journalOf(r.data), byTitle(r.data, 'Town'));
    expect(people.map((p) => [p.npc.title, p.membership.role, p.membership.roleLabel])).toEqual([['Guard Sam', 'other', 'Guard']]);
  });

  it('reads the old kind kingdom from raw text as realm', () => {
    const r = readPack('{"format":"dnd-campaign-pack","version":1,"places":[{"id":"k","name":"K","kind":"kingdom"}]}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { data, id } = withCampaign();
    expect(byTitle(apply(data, plan(data, id, r.pack)).data, 'K').placeKind).toBe('realm');
  });

  it('drops a membership whose place was skipped without a match, and reports it', () => {
    const { data, id } = withCampaign();
    const pack = mini({
      places: [{ id: 'a', name: 'A' }],
      npcs: [{ id: 'n', name: 'N', memberships: [{ placeId: 'a', role: 'staff' }, { placeId: 'ghost', role: 'owner' }] }],
    });
    const read = validatePack(JSON.parse(JSON.stringify(pack)));
    if (!read.ok) throw new Error(read.error);
    const r = apply(data, plan(data, id, read.pack, 'q'));
    expect(byTitle(r.data, 'N').memberships).toEqual([{ placeId: byTitle(r.data, 'A').id, role: 'staff' }]);
  });

  it('keeps a membership to an existing place that is skipped as a duplicate', () => {
    const { data, id } = withCampaign();
    const first = apply(data, plan(data, id, mini({ places: [{ id: 'a', name: 'The Inn' }] }), 'one'));
    const second = apply(first.data, plan(first.data, id, mini({ places: [{ id: 'a', name: 'The Inn' }], npcs: [{ id: 'n', name: 'N', memberships: [{ placeId: 'a', role: 'owner' }] }] }), 'two'), 'x');
    expect(byTitle(second.data, 'N').memberships?.[0]?.placeId).toBe(byTitle(second.data, 'The Inn').id);
  });

  it('overwrite replaces tags and memberships; skip leaves the data identical', () => {
    const { data, id } = withCampaign();
    const first = apply(data, plan(data, id, fullPack(), 'one'));
    const changed = fullPack();
    changed.places[1] = { ...changed.places[1]!, tags: ['coaching inn'], aliases: undefined };
    changed.npcs[0] = { ...changed.npcs[0]!, memberships: [{ placeId: 'anchor', role: 'staff' }] };
    const p = plan(first.data, id, changed, 'two');
    expect(duplicatesOf(p).length).toBe(p.entities.length);
    const skipped = apply(first.data, setAllDuplicates(p, 'skip'), 'y');
    expect(skipped.data).toEqual(first.data);
    const over = apply(first.data, setAllDuplicates(p, 'overwrite'), 'z');
    expect(byTitle(over.data, 'The Rusty Anchor').tags).toEqual(['coaching inn']);
    expect(byTitle(over.data, 'The Rusty Anchor').aliases).toBeUndefined();
    expect(byTitle(over.data, 'Marta Voss').memberships).toEqual([{ placeId: byTitle(over.data, 'The Rusty Anchor').id, role: 'staff' }]);
  });

  describe('duplicate detection with aliases', () => {
    const existing = (): { data: DmData; id: string } => {
      const { data, id } = withCampaign();
      let d = saveNote(data, id, note('old-inn', 'location', 'The Rusty Anchor', { aliases: ['The Anchor'], placeKind: 'inn' }), NOW);
      d = saveNote(d, id, note('old-npc', 'npc', 'Marta Voss', { aliases: ['Old Marta'] }), NOW);
      d = saveNote(d, id, note('other-npc', 'npc', 'The Anchor'), NOW);
      return { data: d, id };
    };

    it('matches a pack name against an existing alias, within the same journal kind', () => {
      const { data, id } = existing();
      const p = plan(data, id, mini({ places: [{ id: 'x', name: 'the  anchor!' }], npcs: [{ id: 'm', name: 'old marta' }] }));
      expect(p.entities[0]).toMatchObject({ duplicateOf: 'old-inn', duplicateVia: 'The Anchor', action: 'skip' });
      expect(p.entities[1]).toMatchObject({ duplicateOf: 'old-npc', duplicateVia: 'Old Marta' });
    });

    it('matches a pack alias against an existing title', () => {
      const { data, id } = existing();
      const p = plan(data, id, mini({ places: [{ id: 'x', name: 'The Salty Anchor', aliases: ['The Rusty Anchor'] }] }));
      expect(p.entities[0]).toMatchObject({ duplicateOf: 'old-inn', duplicateTitle: 'The Rusty Anchor', duplicateVia: 'The Rusty Anchor' });
    });

    it('does not match a place alias to an NPC and keeps plain title matches without a via', () => {
      const { data, id } = existing();
      const p = plan(data, id, mini({ places: [{ id: 'x', name: 'The Rusty Anchor' }, { id: 'y', name: 'Elsewhere' }] }));
      expect(p.entities[0]).toMatchObject({ duplicateOf: 'old-inn' });
      expect(p.entities[0]?.duplicateVia).toBeUndefined();
      expect(p.entities[1]?.duplicateOf).toBeUndefined();
    });

    it('lets two pack entries not claim the same existing entry', () => {
      const { data, id } = existing();
      const p = plan(data, id, mini({ places: [{ id: 'x', name: 'The Anchor' }, { id: 'y', name: 'The Rusty Anchor' }] }));
      expect(p.entities.filter((e) => e.duplicateOf === 'old-inn')).toHaveLength(1);
    });
  });
});

describe('format 1.1: journal views', () => {
  const build = () => {
    const place = note('p1', 'location', 'The Inn', { placeKind: 'inn' });
    const cellar = note('p2', 'location', 'Cellar', { placeKind: 'area', parentId: 'p1' });
    const marta = note('n1', 'npc', 'Marta', {
      role: 'Innkeeper',
      placeId: 'p1',
      memberships: [
        { placeId: 'p1', role: 'owner' },
        { placeId: 'p2', role: 'tender', when: 'from day 3' },
      ],
    });
    const bob = note('n2', 'npc', 'Bob', { role: 'Guard', placeId: 'p1' });
    const amy = note('n3', 'npc', 'Amy', { memberships: [{ placeId: 'p1', role: 'regular' }, { placeId: 'p1', role: 'lodger', when: 'tonight' }] });
    const ghost = note('n4', 'npc', 'Ghost', { memberships: [{ placeId: 'gone', role: 'owner' }] });
    return { journal: [place, cellar, marta, bob, amy, ghost], place, cellar, marta, bob, amy };
  };

  it('lets a membership win over placeId and adds placeId as role other when no membership names it', () => {
    const { marta, bob } = build();
    expect(membershipsOf(marta)).toEqual(marta.memberships);
    expect(membershipsOf(bob)).toEqual([{ placeId: 'p1', role: 'other', roleLabel: 'Guard' }]);
    expect(membershipsOf({ ...bob, role: undefined })).toEqual([{ placeId: 'p1', role: 'other' }]);
    expect(membershipsOf({ ...bob, placeId: undefined })).toEqual([]);
    const elsewhere = { ...marta, placeId: 'p9', memberships: [{ placeId: 'p1', role: 'owner' as const }] };
    expect(membershipsOf(elsewhere).map((m) => m.placeId)).toEqual(['p1', 'p9']);
  });

  it('lists people at a place by name and the places of an NPC', () => {
    const { journal, place, cellar, marta, amy } = build();
    expect(peopleHere(journal, place).map((p) => `${p.npc.title}:${p.membership.role}`)).toEqual(['Amy:regular', 'Amy:lodger', 'Bob:other', 'Marta:owner']);
    expect(peopleHere(journal, cellar).map((p) => [p.npc.title, p.membership.when])).toEqual([['Marta', 'from day 3']]);
    expect(placesOfNpc(journal, marta).map((p) => p.place.title)).toEqual(['The Inn', 'Cellar']);
    expect(placesOfNpc(journal, amy).map((p) => p.membership.role)).toEqual(['regular', 'lodger']);
    expect(peopleHere(journal, marta)).toEqual([]);
    expect(placesOfNpc(journal, place)).toEqual([]);
  });

  it('skips a deleted place, and Undo (restoreNote) brings the people back', () => {
    const { journal } = build();
    const { data, id } = withCampaign();
    let d = data;
    for (const n of journal) d = saveNote(d, id, n, NOW);
    const place = journal[0] as DmNote;
    expect(deleteNoteMessage(journalOf(d), place)).toContain('3 NPCs are listed as belonging here');
    expect(deleteNoteMessage(journalOf(d), journal[3] as DmNote)).not.toContain('NPC');
    d = deleteNote(d, id, 'p1', NOW);
    const marta = journalOf(d).find((n) => n.id === 'n1') as DmNote;
    expect(placesOfNpc(journalOf(d), marta).map((p) => p.place.title)).toEqual(['Cellar']);
    d = restoreNote(d, id, place, NOW, 0);
    expect(peopleHere(journalOf(d), place).map((p) => p.npc.title)).toContain('Marta');
  });

  it('drops an NPC from People here when the NPC is deleted (the saved NPC delete flow)', () => {
    const { journal, place } = build();
    const without = journal.filter((n) => n.id !== 'n1');
    expect(peopleHere(without, place).map((p) => p.npc.title)).not.toContain('Marta');
  });

  it('follows a rename of the place or the NPC without any upkeep', () => {
    const { journal } = build();
    const { data, id } = withCampaign();
    let d = data;
    for (const n of journal) d = saveNote(d, id, n, NOW);
    d = retitleNote(d, id, 'p1', 'The Gilded Inn', NOW);
    d = retitleNote(d, id, 'n1', 'Marta the Cook', NOW);
    const place = journalOf(d).find((n) => n.id === 'p1') as DmNote;
    expect(peopleHere(journalOf(d), place).map((p) => p.npc.title)).toContain('Marta the Cook');
    const marta = journalOf(d).find((n) => n.id === 'n1') as DmNote;
    expect(placesOfNpc(journalOf(d), marta)[0]?.place.title).toBe('The Gilded Inn');
  });

  it('searches tags and aliases, and filters by place kind and tag', () => {
    const journal = [
      note('a', 'location', 'The Rusty Anchor', { placeKind: 'inn', tags: ['alehouse', 'waystation'], aliases: ['Old Sink'] }),
      note('b', 'location', 'Marches', { placeKind: 'kingdom', tags: ['government'] }),
      note('c', 'location', 'Ironford', { placeKind: 'realm' }),
      note('d', 'npc', 'Old Sink Keeper', { aliases: ['Sink'] }),
      note('e', 'location', 'Smithy', { placeKind: 'shop', tags: ['smith'] }),
    ];
    expect(searchJournal(journal, { query: 'alehouse' }).map((h) => h.note.id)).toEqual(['a']);
    expect(searchJournal(journal, { query: 'old sink' }).map((h) => h.note.id)).toEqual(['d', 'a']);
    expect(searchJournal(journal, { kind: 'location', placeKind: 'realm' }).map((h) => h.note.id).sort()).toEqual(['b', 'c']);
    expect(searchJournal(journal, { kind: 'location', placeKind: 'kingdom' }).map((h) => h.note.id).sort()).toEqual(['b', 'c']);
    expect(searchJournal(journal, { kind: 'location', tag: 'smith' }).map((h) => h.note.id)).toEqual(['e']);
    expect(searchJournal(journal, { kind: 'location', placeKind: 'inn', tag: 'smith' })).toEqual([]);
    expect(placeTags(journal)).toEqual(['alehouse', 'government', 'smith', 'waystation']);
    expect(canonicalPlaceKind('kingdom')).toBe('realm');
    expect(canonicalPlaceKind('inn')).toBe('inn');
  });
});

describe('format 1.1: saved data', () => {
  const dataWith = (journal: unknown[]): unknown => {
    const d = createCampaign(emptyDmData(), { id: 'c1', name: 'T', now: NOW });
    return { ...d, campaigns: [{ ...d.campaigns[0], journal }] };
  };
  const loaded = (journal: unknown[]): DmNote[] => (sanitizeDmData(dataWith(journal)).campaigns[0] as DmCampaign).journal;

  it('loads old notes unchanged, including a place of kind kingdom', () => {
    const old = [
      { id: 'a', kind: 'location', title: 'Old', body: 'x', status: 'open', sessionNumber: null, placeKind: 'kingdom', createdAt: 1, updatedAt: 2 },
      { id: 'b', kind: 'npc', title: 'Npc', body: '', status: 'open', sessionNumber: null, placeId: 'a', role: 'Guard', createdAt: 1, updatedAt: 2 },
    ];
    const out = loaded(old);
    expect(out[0]).toEqual(old[0]);
    expect(out[1]).toEqual(old[1]);
    expect(Object.keys(out[0] as object)).not.toContain('tags');
  });

  it('keeps and cleans the new fields', () => {
    const [p, n] = loaded([
      {
        id: 'a',
        kind: 'location',
        title: 'P',
        body: '',
        status: 'open',
        sessionNumber: null,
        placeKind: 'inn',
        tags: ['Smith', 'smith', ' Thin   Place ', 7, '', 'x'.repeat(60)],
        aliases: ['Old', 'old', 'y'.repeat(100)],
        mobile: true,
        availability: ' appears\nday 2 ',
        roomTemplate: { readAloud: ' Dark ', threats: 5, other: 'x', dmReality: '' },
        memberships: [{ placeId: 'z', role: 'owner' }],
        createdAt: 1,
        updatedAt: 2,
      },
      {
        id: 'b',
        kind: 'npc',
        title: 'N',
        body: '',
        status: 'open',
        sessionNumber: null,
        tags: ['no'],
        mobile: true,
        availability: 'no',
        roomTemplate: { readAloud: 'no' },
        aliases: ['Nick'],
        memberships: [
          { placeId: 'a', role: 'owner', roleLabel: ' Head   cook ', when: 'w'.repeat(200) },
          { placeId: 'a', role: 'wizard' },
          { placeId: '', role: 'owner' },
          { role: 'owner' },
          null,
          { placeId: 'b', role: 'other' },
        ],
        createdAt: 1,
        updatedAt: 2,
      },
    ]) as [DmNote, DmNote];
    expect(p.tags).toEqual(['smith', 'thin place', 'x'.repeat(PACK_LIMITS.tagMax)]);
    expect(p.aliases).toEqual(['Old', 'y'.repeat(PACK_LIMITS.aliasMax)]);
    expect(p.mobile).toBe(true);
    expect(p.availability).toBe('appears day 2');
    expect(p.roomTemplate).toEqual({ readAloud: 'Dark' });
    // Memberships belong to NPC notes only.
    expect(p.memberships).toBeUndefined();
    expect(n.tags).toBeUndefined();
    expect(n.mobile).toBeUndefined();
    expect(n.availability).toBeUndefined();
    expect(n.roomTemplate).toBeUndefined();
    expect(n.aliases).toEqual(['Nick']);
    expect(n.memberships).toEqual([
      { placeId: 'a', role: 'owner', roleLabel: 'Head cook', when: 'w'.repeat(PACK_LIMITS.whenMax) },
      { placeId: 'a', role: 'other' },
    ]);
  });

  it('caps the lists and ignores prototype keys', () => {
    const [n] = loaded([
      {
        id: 'b',
        kind: 'npc',
        title: 'N',
        body: '',
        status: 'open',
        sessionNumber: null,
        aliases: Array.from({ length: 30 }, (_v, i) => `a${i}`),
        memberships: Array.from({ length: 40 }, (_v, i) => ({ placeId: `p${i}`, role: 'staff', __proto__: { polluted: true } })),
        createdAt: 1,
        updatedAt: 2,
      },
    ]) as [DmNote];
    expect(n.aliases).toHaveLength(PACK_LIMITS.aliasesMax);
    expect(n.memberships).toHaveLength(PACK_LIMITS.membershipsMax);
    expect(Object.keys(n.memberships?.[0] ?? {}).sort()).toEqual(['placeId', 'role']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('remaps memberships when a campaign is copied and drops those without a place', () => {
    const { data, id } = withCampaign();
    let d = data;
    d = saveNote(d, id, note('p1', 'location', 'Inn'), NOW);
    d = saveNote(d, id, note('n1', 'npc', 'Marta', { memberships: [{ placeId: 'p1', role: 'owner' }, { placeId: 'lost', role: 'staff' }] }), NOW);
    d = saveNote(d, id, note('n2', 'npc', 'Lost', { memberships: [{ placeId: 'lost', role: 'staff' }] }), NOW);
    const copy = cloneCampaign(d.campaigns[0] as DmCampaign, { newId: ids('c'), name: 'Copy', now: NOW });
    const marta = copy.journal.find((n) => n.title === 'Marta') as DmNote;
    const inn = copy.journal.find((n) => n.title === 'Inn') as DmNote;
    expect(inn.id).not.toBe('p1');
    expect(marta.memberships).toEqual([{ placeId: inn.id, role: 'owner' }]);
    expect(copy.journal.find((n) => n.title === 'Lost')?.memberships).toBeUndefined();
    expect(peopleHere(copy.journal, inn).map((p) => p.npc.title)).toEqual(['Marta']);
  });
});

describe('format 1.1: exporting', () => {
  const exported = (data: DmData, id = 'c1') => {
    const r = exportCampaignPack(data, id, { now: NOW });
    if (!r) throw new Error('no campaign');
    return r;
  };

  it('writes version 1.1 and every new field, and a round trip gives identical content', () => {
    const { data, id } = withCampaign();
    const first = apply(data, plan(data, id, fullPack(), 'one')).data;
    const out = exported(first);
    expect(out.pack.version).toBe(1.1);
    const read = readPack(out.json);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const anchor = read.pack.places.find((p) => p.id === 'anchor');
    expect(anchor).toMatchObject({ kind: 'inn', tags: ['alehouse', 'waystation'], aliases: ['The Anchor'], parentId: 'saltmarsh' });
    expect(anchor?.description).toContain('[[id:cellar]]');
    expect(read.pack.places.find((p) => p.id === 'cellar')?.roomTemplate).toEqual({
      readAloud: 'Barrels.',
      dmReality: 'A tunnel to [[id:saltmarsh]].',
      interactables: 'A ring.',
      threats: 'Smugglers.',
    });
    expect(read.pack.places.find((p) => p.id === 'wagon')).toMatchObject({ mobile: true, availability: 'appears from day 2' });
    const marta = read.pack.npcs[0];
    expect(marta?.aliases).toEqual(['Old Marta']);
    expect(marta?.placeId).toBe('saltmarsh');
    expect(marta?.memberships).toEqual([
      { placeId: 'anchor', role: 'owner' },
      { placeId: 'cellar', role: 'tender', roleLabel: 'Keeps the key', when: 'from day 3' },
    ]);
    // Import the export into a fresh campaign and export again: the same pack.
    const second = apply(createCampaign(emptyDmData(), { id: 'c2', name: 'Test', now: NOW }), plan(createCampaign(emptyDmData(), { id: 'c2', name: 'Test', now: NOW }), 'c2', read.pack, 'two'), 'b').data;
    expect(exported(second, 'c2').json).toBe(out.json);
  });

  it('writes realm for a saved kingdom, leaves out tags of NPCs, and skips memberships whose place is gone', () => {
    const { data, id } = withCampaign();
    let d = saveNote(data, id, note('k', 'location', 'Marches', { placeKind: 'kingdom' }), NOW);
    d = saveNote(d, id, note('t', 'npc', 'Tom', { memberships: [{ placeId: 'k', role: 'member', roleLabel: 'Lord' }, { placeId: 'nope', role: 'owner' }] }), NOW);
    const { pack } = exported(d);
    expect(pack.places[0]?.kind).toBe('realm');
    expect(pack.npcs[0]?.memberships).toEqual([{ placeId: pack.places[0]?.id, role: 'member', roleLabel: 'Lord' }]);
    expect(pack.npcs[0]).not.toHaveProperty('placeId');
  });

  it('omits the new fields from places and NPCs that have none, so old campaigns export as before', () => {
    const { data, id } = withCampaign();
    const d = saveNote(saveNote(data, id, note('p', 'location', 'Town', { placeKind: 'town' }), NOW), id, note('n', 'npc', 'Sam', { placeId: 'p' }), NOW);
    const { pack } = exported(d);
    expect(Object.keys(pack.places[0] ?? {}).sort()).toEqual(['id', 'kind', 'name']);
    expect(Object.keys(pack.npcs[0] ?? {}).sort()).toEqual(['id', 'name', 'placeId']);
  });

  it('exports the shipped sample pack with its 1.1 fields intact', () => {
    const text = readFileSync(join(process.cwd(), 'src', 'data', 'sample-campaign-pack.json'), 'utf8');
    const sample = readPack(text);
    if (!sample.ok) throw new Error(sample.error);
    expect(sample.issues).toEqual([]);
    const { data, id } = withCampaign();
    const imported = apply(data, plan(data, id, sample.pack)).data;
    const out = readPack(exported(imported).json);
    if (!out.ok) throw new Error(out.error);
    for (const p of sample.pack.places) {
      const got = out.pack.places.find((x) => x.id === p.id);
      expect(got?.kind).toBe(p.kind);
      expect(got?.tags).toEqual(p.tags);
      expect(got?.aliases).toEqual(p.aliases);
      expect(got?.mobile).toEqual(p.mobile);
      expect(got?.roomTemplate !== undefined).toBe(p.roomTemplate !== undefined);
    }
    for (const n of sample.pack.npcs) {
      expect(out.pack.npcs.find((x) => x.id === n.id)?.memberships).toEqual(n.memberships);
    }
  });
});

describe('format 1.1: generated taverns and shops', () => {
  const rng = createSeededRng(4);
  const emptyData = (): DmData => createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });

  it('saves a tavern as an inn with the owner as an owner membership', () => {
    const owner = generateNpc(rng, { name: 'Brenna', role: 'innkeeper' });
    const r = savePlaceWithOwner(emptyData(), 'c', { kind: 'tavern', name: 'The Gilded Lantern' }, owner, { place: 'p', owner: 'o' }, 9);
    const journal = r.data.campaigns[0]?.journal ?? [];
    const place = journal.find((n) => n.id === 'p') as DmNote;
    const person = journal.find((n) => n.id === 'o') as DmNote;
    expect(place.placeKind).toBe('inn');
    expect(place.tags).toBeUndefined();
    expect(person.memberships).toEqual([{ placeId: 'p', role: 'owner' }]);
    expect(peopleHere(journal, place).map((x) => [x.npc.title, x.membership.role])).toEqual([['Brenna', 'owner']]);
    // The body and the [[links]] are what they were before.
    expect(place.body).toBe('A tavern.\nOwner: [[Brenna]].\n');
  });

  it('saves a shop as a shop tagged with its trade', () => {
    const owner = generateNpc(rng, { name: 'Brenna' });
    const r = savePlaceWithOwner(emptyData(), 'c', { kind: 'shop', name: "Brenna's Smithy", trade: 'Blacksmith' }, owner, { place: 'p', owner: 'o' }, 9);
    const place = r.data.campaigns[0]?.journal.find((n) => n.id === 'p') as DmNote;
    expect(place.placeKind).toBe('shop');
    expect(place.tags).toEqual(['blacksmith']);
    const plain = savePlaceWithOwner(emptyData(), 'c', { kind: 'shop', name: 'Shop' }, owner, { place: 'p', owner: 'o' }, 9);
    expect(plain.data.campaigns[0]?.journal.find((n) => n.id === 'p')?.tags).toBeUndefined();
    const long = savePlaceWithOwner(emptyData(), 'c', { kind: 'shop', name: 'S', trade: 'x'.repeat(80) }, owner, { place: 'p', owner: 'o' }, 9);
    expect(long.data.campaigns[0]?.journal.find((n) => n.id === 'p')?.tags?.[0]).toHaveLength(PACK_LIMITS.tagMax);
  });
});
