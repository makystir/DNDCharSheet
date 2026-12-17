/**
 * Campaign pack format 1.1, Group 2: place menus and rumour tables linked to places.
 * Prices in a pack are the DM's own homebrew, so no rulebook applies; catalog references are checked against the
 * third-party shop catalog (src/data/shop-catalog.ts) only for existence.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ATTRIBUTION, SHOP_ITEMS } from '../../data/shop-catalog';
import type { DmData, DmMenu, DmNote } from '../../types/dm';
import { cloneCampaign, createCampaign, emptyDmData } from '../dm-campaign';
import { generateNpc, savePlaceWithOwner } from '../dm-generators';
import { searchJournal, saveNote } from '../dm-journal';
import {
  MENU_ITEM_KINDS,
  MENU_ITEM_KIND_INFO,
  MENU_LIMITS,
  PRICE_PATTERN,
  findShopId,
  isPriceText,
  menuFromShopMenu,
  menuLine,
  menuUsesCatalog,
  placeMenuText,
  resolveCatalogRef,
} from '../dm-menu';
import { PACK_LIMITS, readPack, validatePack } from '../dm-pack';
import { applyPackPlan, planPackImport } from '../dm-pack-import';
import { exportCampaignPack } from '../dm-pack-export';
import { buildPackSchema } from '../dm-pack-schema';
import { sanitizeDmData } from '../dm-sanitize';
import { generateShopMenu, resolveShopChoices } from '../dm-shop-menu';
import { tablesOfPlace } from '../dm-tables';
import { createSeededRng } from '../random';

const NOW = 1_700_000_000_000;
const ids = (prefix: string) => {
  let n = 0;
  return () => `${prefix}-${++n}`;
};
const DAGGER = 'blacksmith-armory-weapons-simple-melee-weapons-dagger';
const base = { format: 'dnd-campaign-pack', version: 1.1 };
const inn = (extra: Record<string, unknown> = {}) => ({ id: 'inn', name: 'The Inn', kind: 'inn', ...extra });
const okPack = (raw: unknown) => {
  const r = validatePack(raw);
  if (!r.ok) throw new Error(r.error);
  return r;
};
function withCampaign(): { data: DmData; id: string } {
  return { data: createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: NOW }), id: 'c1' };
}
function importPack(data: DmData, id: string, raw: unknown, prefix = 'p'): DmData {
  const r = okPack(raw);
  const plan = planPackImport(data, id, r.pack, { newId: ids(prefix), now: NOW });
  const done = applyPackPlan(data, plan, { newId: ids(`${prefix}x`), now: NOW });
  if (!done.ok) throw new Error(done.error);
  return done.data;
}
const journalOf = (d: DmData, id = 'c1') => d.campaigns.find((c) => c.id === id)?.journal ?? [];
const MENU = {
  title: 'Tonight',
  tier: 'cheap',
  sections: [
    {
      name: 'Food',
      items: [
        { name: 'Ale', kind: 'meal', priceText: '4 cp' },
        { name: 'Stew', kind: 'meal', priceText: '1 sp', description: 'Fresh.', limitedStock: true },
        { name: 'Omelet', kind: 'meal', catalogRef: { shop: 'meals-and-inn-prices', name: 'Cheese Omelet' } },
      ],
    },
    { name: 'Rooms', items: [{ name: 'Room', kind: 'room', priceText: '2 sp per night' }] },
  ],
};

describe('price text', () => {
  it.each(['5 gp', '3 sp 2 cp', '0.5 gp', '1,000 gp', '5gp', '2 sp per night', '2 gp / day', '5 cp/night', 'free', 'Free', '1 pp'])('accepts %s', (t) => {
    expect(isPriceText(t)).toBe(true);
  });
  it.each(['', 'about 5 gold', '5 coins', 'gp', '5', '5 gp and a favour', '5 ep', '5 GP', '1 gp 2', 'x'.repeat(41)])('rejects %j', (t) => {
    expect(isPriceText(t)).toBe(false);
  });
  it('is the same pattern the JSON Schema states', () => {
    expect(new RegExp(PRICE_PATTERN).test('3 sp 2 cp')).toBe(true);
    const schema = JSON.stringify(buildPackSchema());
    expect(schema).toContain('priceText');
    expect(schema).toContain(JSON.stringify(PRICE_PATTERN).slice(1, -1));
  });
});

describe('catalog references', () => {
  it('finds a shop by id or printed name and an item by id or name', () => {
    expect(findShopId('meals-and-inn-prices')).toBe('meals-and-inn-prices');
    expect(findShopId('Meals & Inn Prices')).toBeUndefined();
    const byId = resolveCatalogRef({ id: DAGGER });
    expect(byId.ok && byId.item.name).toBe('Dagger');
    const byName = resolveCatalogRef({ shop: 'blacksmith-armory', name: 'dagger' });
    expect(byName.ok && byName.item.id).toBe(DAGGER);
  });
  it('says why a reference does not resolve', () => {
    expect(resolveCatalogRef({ id: 'nope' })).toMatchObject({ ok: false });
    expect(resolveCatalogRef({ name: 'Unobtainium Rod' })).toMatchObject({ ok: false });
    expect(resolveCatalogRef({ shop: 'no-shop', name: 'Dagger' })).toMatchObject({ ok: false });
    expect(resolveCatalogRef({})).toMatchObject({ ok: false });
  });
  it('uses the name when the id is unknown but a name is given', () => {
    const r = resolveCatalogRef({ id: 'nope', name: 'Dagger', shop: 'blacksmith-armory' });
    expect(r.ok && r.item.id).toBe(DAGGER);
  });
  it('flags a name that is in several shops when no shop is given', () => {
    const counts = new Map<string, number>();
    for (const i of SHOP_ITEMS) counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
    const dup = [...counts].find(([, n]) => n > 1)?.[0];
    expect(dup).toBeDefined();
    const r = resolveCatalogRef({ name: dup });
    expect(r.ok && r.ambiguous).toBe(true);
  });
  it('shows the catalog price of the tier, or the own price with the catalog price beside it', () => {
    const dagger = SHOP_ITEMS.find((i) => i.id === DAGGER);
    const menu: DmMenu = { tier: 'cheap', sections: [{ items: [] }] };
    expect(menuLine(menu, { name: 'Dagger', kind: 'good', catalogRef: { id: DAGGER } }).price).toBe(dagger?.cheap?.text);
    expect(menuLine({ ...menu, tier: undefined }, { name: 'Dagger', kind: 'good', catalogRef: { id: DAGGER } }).price).toBe(dagger?.normal?.text);
    const own = menuLine(menu, { name: 'Dagger', kind: 'good', priceText: '9 gp', catalogRef: { id: DAGGER } });
    expect(own.price).toBe('9 gp');
    expect(own.catalogPrice?.text).toBe(dagger?.cheap?.text);
    expect(menuLine(menu, { name: 'Thing', kind: 'other' }).price).toBeUndefined();
  });
});

describe('reading menus from a pack', () => {
  it('reads sections and items, with every item field', () => {
    const r = okPack({ ...base, places: [inn({ menu: MENU })] });
    expect(r.issues).toEqual([]);
    expect(r.pack.places[0]?.menu).toEqual(MENU);
  });
  it('defaults the kind to other and leaves the tier out when absent', () => {
    const r = okPack({ ...base, places: [inn({ menu: { sections: [{ items: [{ name: 'Thing' }] }] } })] });
    expect(r.pack.places[0]?.menu).toEqual({ sections: [{ items: [{ name: 'Thing', kind: 'other' }] }] });
  });
  it('warns about a price that is not a price and keeps the item without it', () => {
    const r = okPack({ ...base, places: [inn({ menu: { sections: [{ items: [{ name: 'Ale', priceText: 'about 5 gold' }] }] } })] });
    expect(r.pack.places[0]?.menu?.sections[0]?.items[0]).toEqual({ name: 'Ale', kind: 'other' });
    expect(r.issues.map((i) => [i.severity, i.path])).toEqual([['warning', 'places[0].menu.sections[0].items[0].priceText']]);
  });
  it('drops a catalog reference that matches nothing, with a warning, and keeps the item and its own price', () => {
    const r = okPack({
      ...base,
      places: [inn({ menu: { sections: [{ items: [{ name: 'Rod', priceText: '5 gp', catalogRef: { name: 'Unobtainium Rod' } }] }] } })],
    });
    expect(r.pack.places[0]?.menu?.sections[0]?.items[0]).toEqual({ name: 'Rod', kind: 'other', priceText: '5 gp' });
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]?.path).toBe('places[0].menu.sections[0].items[0].catalogRef');
    expect(r.issues[0]?.severity).toBe('warning');
  });
  it('warns about an ambiguous catalog name without a shop', () => {
    const counts = new Map<string, number>();
    for (const i of SHOP_ITEMS) counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
    const dup = [...counts].find(([, n]) => n > 1)?.[0];
    const r = okPack({ ...base, places: [inn({ menu: { sections: [{ items: [{ name: 'X', catalogRef: { name: dup } }] }] } })] });
    expect(r.issues.map((i) => i.message).join(' ')).toContain('several catalog shops');
    expect(r.pack.places[0]?.menu?.sections[0]?.items[0]?.catalogRef).toEqual({ name: dup });
  });
  it('needs an id or a name in a catalog reference', () => {
    const r = okPack({ ...base, places: [inn({ menu: { sections: [{ items: [{ name: 'X', catalogRef: { shop: 'blacksmith-armory' } }] }] } })] });
    expect(r.pack.places[0]?.menu?.sections[0]?.items[0]?.catalogRef).toBeUndefined();
    expect(r.issues.some((i) => i.severity === 'error')).toBe(true);
  });
  it('drops empty sections and a menu with no items, and reports it', () => {
    const r = okPack({ ...base, places: [inn({ menu: { sections: [{ name: 'Empty', items: [] }] } })] });
    expect(r.pack.places[0]?.menu).toBeUndefined();
    expect(r.issues.map((i) => i.path)).toContain('places[0].menu');
    const two = okPack({ ...base, places: [inn({ menu: { sections: [{ name: 'Empty', items: [] }, { items: [{ name: 'A' }] }] } })] });
    expect(two.pack.places[0]?.menu?.sections).toEqual([{ items: [{ name: 'A', kind: 'other' }] }]);
  });
  it('strips HTML, keeps one-line text and cuts text to the limits', () => {
    const r = okPack({
      ...base,
      places: [
        inn({
          menu: {
            title: '<b>Menu</b>\nnow',
            sections: [{ name: 'S'.repeat(100), items: [{ name: '<script>x</script>Ale\n(mug)', description: 'd'.repeat(400) }] }],
          },
        }),
      ],
    });
    const menu = r.pack.places[0]?.menu;
    expect(menu?.title).toBe('Menu now');
    expect(menu?.sections[0]?.name).toHaveLength(MENU_LIMITS.sectionNameMax);
    expect(menu?.sections[0]?.items[0]?.name).toBe('Ale (mug)');
    expect(menu?.sections[0]?.items[0]?.description).toHaveLength(MENU_LIMITS.descriptionMax);
    expect(JSON.stringify(menu)).not.toContain('<');
  });
  it('caps sections, items per section and items in all', () => {
    const item = (n: number) => ({ name: `Item ${n}` });
    const sections = Array.from({ length: 20 }, (_, s) => ({ name: `S${s}`, items: Array.from({ length: 60 }, (_, i) => item(i)) }));
    const r = okPack({ ...base, places: [inn({ menu: { sections } })] });
    const menu = r.pack.places[0]?.menu;
    expect(menu?.sections.length).toBeLessThanOrEqual(MENU_LIMITS.sectionsMax);
    expect(menu?.sections[0]?.items).toHaveLength(MENU_LIMITS.itemsPerSectionMax);
    const total = menu?.sections.reduce((n, s) => n + s.items.length, 0) ?? 0;
    expect(total).toBeLessThanOrEqual(MENU_LIMITS.itemsMax);
    expect(total).toBe(MENU_LIMITS.itemsMax);
    expect(r.issues.length).toBeGreaterThan(0);
  });
  it('ignores prototype keys inside a menu', () => {
    const raw = JSON.parse(
      '{"format":"dnd-campaign-pack","version":1.1,"places":[{"id":"a","name":"A","menu":{"__proto__":{"x":1},"sections":[{"items":[{"name":"N","constructor":{"y":1}}]}]}}]}',
    ) as unknown;
    const r = okPack(raw);
    expect(Object.getPrototypeOf(r.pack.places[0]?.menu)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(r.issues.every((i) => i.severity === 'warning')).toBe(true);
  });
  it('reads a version 1 pack with no menus unchanged', () => {
    const r = okPack({ format: 'dnd-campaign-pack', version: 1, places: [{ id: 'a', name: 'A', kind: 'kingdom' }] });
    expect(r.pack.places[0]).toEqual({ id: 'a', name: 'A', kind: 'realm' });
    expect(r.issues).toEqual([]);
  });
});

describe('rumour tables in a pack', () => {
  const table = (extra: Record<string, unknown> = {}) => ({ id: 'rumours', name: 'Rumours', mode: 'list', rows: [{ text: 'One' }], ...extra });
  it('reads tableIds on a place and placeId on a table', () => {
    const r = okPack({ ...base, places: [inn({ tableIds: ['rumours', 'rumours', 'other'] })], tables: [table({ placeId: 'inn' })] });
    expect(r.pack.places[0]?.tableIds).toEqual(['rumours', 'other']);
    expect(r.pack.tables[0]?.placeId).toBe('inn');
    expect(r.issues.map((i) => i.path)).toEqual(['places[0].tableIds[2]']);
  });
  it('warns when a link points at the wrong kind of entity', () => {
    const r = okPack({ ...base, places: [inn({ tableIds: ['inn'] })], tables: [table({ placeId: 'rumours' })] });
    expect(r.issues.map((i) => i.path).sort()).toEqual(['places[0].tableIds[0]', 'tables[0].placeId']);
  });
  it('caps tableIds', () => {
    const many = Array.from({ length: 15 }, (_, i) => `t${i}`);
    const r = okPack({ ...base, places: [inn({ tableIds: many })] });
    expect(r.pack.places[0]?.tableIds).toHaveLength(PACK_LIMITS.tableIdsMax);
  });
});

describe('importing menus and tables', () => {
  const pack = (extra: Record<string, unknown> = {}) => ({
    ...base,
    title: 'T',
    places: [inn({ menu: MENU, tableIds: ['listed'] }), { id: 'cellar', name: 'Cellar', kind: 'area' }],
    tables: [
      { id: 'listed', name: 'Listed', mode: 'list', rows: [{ text: 'A' }] },
      { id: 'owned', name: 'Owned', mode: 'list', rows: [{ text: 'B' }], placeId: 'inn' },
    ],
    ...extra,
  });
  it('writes the menu and the links with the final ids', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, pack());
    const place = journalOf(next).find((n) => n.title === 'The Inn') as DmNote;
    expect(place.menu).toEqual(MENU);
    const tables = next.campaigns[0]?.ext?.tables ?? [];
    const listed = tables.find((t) => t.name === 'Listed');
    const owned = tables.find((t) => t.name === 'Owned');
    expect(place.tableIds).toEqual([listed?.id]);
    expect(owned?.placeId).toBe(place.id);
    expect(listed?.placeId).toBeUndefined();
    expect(tablesOfPlace(tables, place).map((t) => t.name)).toEqual(['Listed', 'Owned']);
  });
  it('does not change the input data, and importing again finds everything as duplicates', () => {
    const { data, id } = withCampaign();
    const before = JSON.stringify(data);
    const next = importPack(data, id, pack());
    expect(JSON.stringify(data)).toBe(before);
    const r = okPack(pack());
    const plan = planPackImport(next, id, r.pack, { newId: ids('q'), now: NOW });
    expect(plan.entities.every((e) => e.duplicateOf !== undefined)).toBe(true);
  });
  it('overwrite replaces the menu; skip leaves it', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, pack());
    const changed = pack({ places: [inn({ menu: { sections: [{ items: [{ name: 'Only', priceText: '1 gp' }] }] } })] });
    const r = okPack(changed);
    const plan = planPackImport(first, id, r.pack, { newId: ids('o'), now: NOW });
    const skipped = applyPackPlan(first, plan, { newId: ids('s'), now: NOW });
    expect(skipped.ok && journalOf(skipped.data).find((n) => n.title === 'The Inn')?.menu).toEqual(MENU);
    const over = { ...plan, entities: plan.entities.map((e) => (e.duplicateOf !== undefined ? { ...e, action: 'overwrite' as const } : e)) };
    const overwritten = applyPackPlan(first, over, { newId: ids('w'), now: NOW });
    expect(overwritten.ok && journalOf(overwritten.data).find((n) => n.title === 'The Inn')?.menu?.sections[0]?.items[0]?.name).toBe('Only');
  });
  it('drops a table link whose table is not in the pack', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { ...base, places: [inn({ tableIds: ['missing'] })] });
    expect(journalOf(next)[0]?.tableIds).toBeUndefined();
  });
  it('imports a version 1 pack without menus unchanged', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { format: 'dnd-campaign-pack', version: 1, places: [{ id: 'a', name: 'A', kind: 'kingdom' }], tables: [{ id: 't', name: 'T', mode: 'list', rows: [{ text: 'x' }] }] });
    expect(journalOf(next)[0]).not.toHaveProperty('menu');
    expect(journalOf(next)[0]).not.toHaveProperty('tableIds');
    expect(next.campaigns[0]?.ext?.tables?.[0]).not.toHaveProperty('placeId');
  });
});

describe('exporting menus and tables', () => {
  const exported = (data: DmData, id = 'c1') => {
    const r = exportCampaignPack(data, id, { now: NOW });
    if (!r) throw new Error('no campaign');
    return r;
  };
  it('round trips: export, import into a new campaign, export again gives the same text', () => {
    const { data, id } = withCampaign();
    const first = importPack(
      data,
      id,
      {
        ...base,
        title: 'T',
        places: [inn({ menu: MENU, tableIds: ['listed'] })],
        tables: [
          { id: 'listed', name: 'Listed', mode: 'list', rows: [{ text: 'A' }] },
          { id: 'owned', name: 'Owned', mode: 'die', sides: 2, rows: [{ text: 'B', from: 1, to: 2 }], placeId: 'inn' },
        ],
      },
      'a',
    );
    const out = exported(first);
    expect(out.pack.places[0]?.menu).toEqual(MENU);
    expect(out.pack.places[0]?.tableIds).toEqual(['listed']);
    expect(out.pack.tables.find((t) => t.id === 'owned')?.placeId).toBe('inn');
    expect(out.pack.tables.find((t) => t.id === 'listed')).not.toHaveProperty('placeId');
    const read = readPack(out.json);
    expect(read.ok && read.issues).toEqual([]);
    if (!read.ok) return;
    const fresh = createCampaign(emptyDmData(), { id: 'c2', name: 'Test', now: NOW });
    const second = importPack(fresh, 'c2', JSON.parse(out.json), 'b');
    expect(exported(second, 'c2').json).toBe(out.json);
  });
  it('leaves menu and links out of places and tables that have none, so old campaigns export as before', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { ...base, places: [{ id: 'a', name: 'A', kind: 'town' }], tables: [{ id: 't', name: 'T', mode: 'list', rows: [{ text: 'x' }] }] });
    const out = exported(next);
    expect(out.pack.places[0]).not.toHaveProperty('menu');
    expect(out.pack.places[0]).not.toHaveProperty('tableIds');
    expect(out.pack.tables[0]).not.toHaveProperty('placeId');
  });
  it('leaves out a link to a table that was deleted', () => {
    const { data, id } = withCampaign();
    const d = saveNote(data, id, { id: 'p', kind: 'location', title: 'P', body: '', status: 'open', sessionNumber: null, tableIds: ['gone'], createdAt: 1, updatedAt: 1 }, NOW);
    expect(exported(d).pack.places[0]).not.toHaveProperty('tableIds');
  });
  it('exports the shipped sample pack with its menu and table links intact', () => {
    const text = readFileSync(join(process.cwd(), 'src', 'data', 'sample-campaign-pack.json'), 'utf8');
    const r = readPack(text);
    expect(r.ok && r.issues).toEqual([]);
    if (!r.ok) return;
    const { data, id } = withCampaign();
    const next = importPack(data, id, r.pack);
    const out = exported(next);
    expect(out.pack.places.find((p) => p.id === 'rusty-anchor')?.menu).toEqual(r.pack.places.find((p) => p.id === 'rusty-anchor')?.menu);
    expect(out.pack.places.find((p) => p.id === 'saltmarsh')?.tableIds).toEqual(['road-events']);
    expect(out.pack.tables.find((t) => t.id === 'tavern-rumours')?.placeId).toBe('rusty-anchor');
  });
});

describe('saved data', () => {
  const place = (extra: Record<string, unknown>) => ({ id: 'p', kind: 'location', title: 'P', body: '', status: 'open', sessionNumber: null, createdAt: 1, updatedAt: 1, ...extra });
  const load = (note: Record<string, unknown>, tables?: unknown) => {
    const d = createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
    return sanitizeDmData({ ...d, campaigns: [{ ...d.campaigns[0], journal: [note], ...(tables ? { ext: { tables } } : {}) }] });
  };
  it('loads an old place unchanged', () => {
    const d = load(place({ placeKind: 'inn' }));
    expect(d.campaigns[0]?.journal[0]).not.toHaveProperty('menu');
    expect(d.campaigns[0]?.journal[0]).not.toHaveProperty('tableIds');
  });
  it('keeps and cleans a menu', () => {
    const d = load(
      place({
        menu: {
          title: 'T\nitle',
          tier: 'wrong',
          sections: [
            { name: 'A', items: [{ name: 'Ale', kind: 'bogus', priceText: 'lots', catalogRef: { id: DAGGER, extra: 1 }, limitedStock: 'yes' }, { name: '' }, 5] },
            { name: 'Empty', items: [] },
            'junk',
          ],
        },
        tableIds: ['a', 'a', 5, 'b'],
      }),
    );
    const n = d.campaigns[0]?.journal[0];
    expect(n?.menu).toEqual({ title: 'T itle', sections: [{ name: 'A', items: [{ name: 'Ale', kind: 'other', catalogRef: { id: DAGGER } }] }] });
    expect(n?.tableIds).toEqual(['a', 'b']);
  });
  it('keeps a valid price and the tier', () => {
    const d = load(place({ menu: { tier: 'expensive', sections: [{ items: [{ name: 'Ale', kind: 'meal', priceText: '4 cp', limitedStock: true }] }] } }));
    expect(d.campaigns[0]?.journal[0]?.menu).toEqual({ tier: 'expensive', sections: [{ items: [{ name: 'Ale', kind: 'meal', priceText: '4 cp', limitedStock: true }] }] });
  });
  it('only keeps a menu on places', () => {
    const d = load({ ...place({}), kind: 'npc', menu: { sections: [{ items: [{ name: 'A' }] }] }, tableIds: ['a'] });
    expect(d.campaigns[0]?.journal[0]).not.toHaveProperty('menu');
    expect(d.campaigns[0]?.journal[0]).not.toHaveProperty('tableIds');
  });
  it('caps the sizes', () => {
    const sections = Array.from({ length: 20 }, () => ({ items: Array.from({ length: 60 }, (_, i) => ({ name: `I${i}` })) }));
    const d = load(place({ menu: { sections }, tableIds: Array.from({ length: 30 }, (_, i) => `t${i}`) }));
    const n = d.campaigns[0]?.journal[0];
    expect(n?.menu?.sections.length).toBeLessThanOrEqual(MENU_LIMITS.sectionsMax);
    expect(n?.menu?.sections.reduce((t, s) => t + s.items.length, 0)).toBe(MENU_LIMITS.itemsMax);
    expect(n?.tableIds).toHaveLength(PACK_LIMITS.tableIdsMax);
  });
  it('keeps a table placeId and drops a bad one', () => {
    const t = (placeId: unknown) => ({ id: 't', name: 'T', mode: 'list', rows: [{ text: 'x' }], placeId });
    expect(load(place({}), [t('p')]).campaigns[0]?.ext?.tables?.[0]?.placeId).toBe('p');
    expect(load(place({}), [t(5)]).campaigns[0]?.ext?.tables?.[0]).not.toHaveProperty('placeId');
  });
  it('remaps a table place when a campaign is copied', () => {
    const { data, id } = withCampaign();
    const first = importPack(data, id, { ...base, places: [inn({ tableIds: ['listed'] })], tables: [{ id: 'listed', name: 'L', mode: 'list', rows: [{ text: 'A' }], placeId: 'inn' }] });
    const source = first.campaigns[0];
    if (!source) throw new Error('no campaign');
    const copy = cloneCampaign(source, { newId: ids('n'), name: 'Copy', now: NOW });
    const copiedPlace = copy.journal[0];
    expect(copy.ext?.tables?.[0]?.placeId).toBe(copiedPlace?.id);
    expect(copiedPlace?.tableIds).toEqual(source.journal[0]?.tableIds);
    expect(copiedPlace?.menu).toBeUndefined();
  });
});

describe('searching menus', () => {
  it('finds a place by an item or section name on its menu', () => {
    const { data, id } = withCampaign();
    const next = importPack(data, id, { ...base, places: [inn({ menu: MENU })] });
    const journal = journalOf(next);
    expect(searchJournal(journal, { query: 'stew' }).map((h) => h.note.title)).toEqual(['The Inn']);
    expect(searchJournal(journal, { query: 'rooms' }).map((h) => h.note.title)).toEqual(['The Inn']);
    expect(searchJournal(journal, { query: 'dragon' })).toEqual([]);
  });
});

describe('menu text', () => {
  const menu: DmMenu = {
    title: 'Tonight',
    tier: 'cheap',
    sections: [
      {
        name: 'Food',
        items: [
          { name: 'Ale', kind: 'meal', priceText: '4 cp' },
          { name: 'Stew', kind: 'meal', priceText: '1 sp', description: 'Fresh.', limitedStock: true },
          { name: 'Dagger', kind: 'good', catalogRef: { id: DAGGER } },
          { name: 'Haggle', kind: 'other' },
        ],
      },
    ],
  };
  it('lists the lines with their prices, notes and descriptions', () => {
    const text = placeMenuText(menu, 'The Inn');
    const dagger = SHOP_ITEMS.find((i) => i.id === DAGGER)?.cheap?.text;
    expect(text.split('\n')[0]).toBe('Tonight: The Inn (Cheap catalog prices)');
    expect(text).toContain('- Ale: 4 cp (meal)');
    expect(text).toContain('- Stew: 1 sp (meal; limited stock)\n  Fresh.');
    expect(text).toContain(`- Dagger: ${dagger} (good)`);
    expect(text).toContain('- Haggle\n');
  });
  it('ends with the catalog attribution only when a catalog price is on the menu', () => {
    expect(placeMenuText(menu, 'X').endsWith(ATTRIBUTION)).toBe(true);
    const own: DmMenu = { sections: [{ items: [{ name: 'Ale', kind: 'meal', priceText: '4 cp' }] }] };
    expect(menuUsesCatalog(own)).toBe(false);
    const t = placeMenuText(own, 'X');
    expect(t).not.toContain(ATTRIBUTION);
    expect(t.split('\n')[0]).toBe('Menu: X');
  });
  it('notes the catalog price beside a price of the DM own', () => {
    const t = placeMenuText({ sections: [{ items: [{ name: 'Dagger', kind: 'good', priceText: '9 gp', catalogRef: { id: DAGGER } }] }] }, 'X');
    expect(t).toContain('- Dagger: 9 gp (catalog 2 gp; good)');
  });
  it('has a label and a full description for every kind', () => {
    for (const k of MENU_ITEM_KINDS) {
      expect(MENU_ITEM_KIND_INFO[k].label.length).toBeGreaterThan(0);
      expect(MENU_ITEM_KIND_INFO[k].description.length).toBeGreaterThan(20);
    }
  });
});

describe('generated taverns and shops carry their menu on the place', () => {
  const rng = createSeededRng(4);
  const emptyData = (): DmData => createCampaign(emptyDmData(), { id: 'c', name: 'T', now: 1 });
  const generated = (kind: string) => {
    const choice = resolveShopChoices(createSeededRng(7), kind, { locale: 'urban', tier: 'normal' });
    return generateShopMenu(createSeededRng(8), choice.kindId, choice.options);
  };
  it('turns a generated tavern menu into catalog references of the generated tier', () => {
    const shopMenu = generated('tavern');
    const menu = menuFromShopMenu(shopMenu);
    expect(menu?.tier).toBe('normal');
    const items = menu?.sections.flatMap((s) => s.items) ?? [];
    expect(items.length).toBe(shopMenu.entries.length);
    expect(items.every((i) => i.catalogRef?.id !== undefined && i.priceText === undefined)).toBe(true);
    expect(items.some((i) => i.kind === 'room')).toBe(true);
    expect(items.some((i) => i.kind === 'meal')).toBe(true);
    for (const i of items) expect(resolveCatalogRef(i.catalogRef ?? {}).ok).toBe(true);
    expect(menuUsesCatalog(menu as DmMenu)).toBe(true);
  });
  it('turns a generated shop menu into goods, with the shop services marked', () => {
    const menu = menuFromShopMenu(generated('jeweler'));
    expect(menu?.sections.length).toBeGreaterThan(0);
    const items = menu?.sections.flatMap((s) => s.items) ?? [];
    expect(items.every((i) => ['good', 'service'].includes(i.kind))).toBe(true);
    expect(items.some((i) => i.kind === 'service')).toBe(true);
  });
  it('gives nothing for a menu with no entries', () => {
    const shopMenu = { ...generated('jeweler'), entries: [] };
    expect(menuFromShopMenu(shopMenu)).toBeUndefined();
  });
  it('attaches the menu to the inn place and keeps the body as it was', () => {
    const owner = generateNpc(rng, { name: 'Brenna', role: 'innkeeper' });
    const menu = menuFromShopMenu(generated('tavern')) as DmMenu;
    const r = savePlaceWithOwner(emptyData(), 'c', { kind: 'tavern', name: 'The Gilded Lantern', menu }, owner, { place: 'p', owner: 'o' }, 9);
    const place = r.data.campaigns[0]?.journal.find((n) => n.id === 'p') as DmNote;
    expect(place.placeKind).toBe('inn');
    expect(place.menu).toEqual(menu);
    expect(place.body).toBe('A tavern.\nOwner: [[Brenna]].\n');
  });
  it('attaches the menu to the shop place', () => {
    const owner = generateNpc(rng, { name: 'Brenna' });
    const menu = menuFromShopMenu(generated('jeweler')) as DmMenu;
    const r = savePlaceWithOwner(emptyData(), 'c', { kind: 'shop', name: "Brenna's Smithy", trade: 'Blacksmith', menu }, owner, { place: 'p', owner: 'o' }, 9);
    const place = r.data.campaigns[0]?.journal.find((n) => n.id === 'p') as DmNote;
    expect(place.placeKind).toBe('shop');
    expect(place.menu).toEqual(menu);
    // A saved menu survives the app's own load and a pack export.
    const loaded = sanitizeDmData(JSON.parse(JSON.stringify(r.data)));
    expect(loaded.campaigns[0]?.journal.find((n) => n.id === 'p')?.menu).toEqual(menu);
    const out = exportCampaignPack(r.data, 'c', { now: NOW });
    expect(out?.pack.places[0]?.menu).toEqual(menu);
    expect(readPack(out?.json ?? '').ok).toBe(true);
  });
  it('saves a place without a menu exactly as before', () => {
    const owner = generateNpc(rng, { name: 'Brenna' });
    const r = savePlaceWithOwner(emptyData(), 'c', { kind: 'shop', name: 'S' }, owner, { place: 'p', owner: 'o' }, 9);
    expect(r.data.campaigns[0]?.journal.find((n) => n.id === 'p')).not.toHaveProperty('menu');
  });
});

describe('tablesOfPlace', () => {
  const t = (id: string, placeId?: string) => ({ id, name: id, mode: 'list' as const, rows: [{ text: 'x' }], ...(placeId ? { placeId } : {}) });
  it('lists named tables first in their order, then tables that name the place, each once', () => {
    const tables = [t('a', 'p'), t('b'), t('c', 'p'), t('d', 'other')];
    const place = { id: 'p', kind: 'location' as const, tableIds: ['c', 'b', 'c', 'gone'] };
    expect(tablesOfPlace(tables, place).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('is empty for notes that are not places', () => {
    expect(tablesOfPlace([t('a', 'p')], { id: 'p', kind: 'npc' })).toEqual([]);
  });
});

describe('schema and documents', () => {
  it('describes menu, tableIds and placeId, and the price pattern', () => {
    const schema = buildPackSchema() as { properties: Record<string, { items: { properties: Record<string, Record<string, unknown>> } }> };
    const place = schema.properties.places?.items.properties;
    expect(place?.menu).toBeDefined();
    expect(place?.tableIds).toMatchObject({ type: 'array', maxItems: PACK_LIMITS.tableIdsMax });
    expect(schema.properties.tables?.items.properties.placeId).toBeDefined();
    const text = readFileSync(join(process.cwd(), 'src', 'data', 'dm-pack.schema.json'), 'utf8');
    expect(text).toContain('"priceText"');
    expect(text).toContain('"catalogRef"');
  });
  it('is named in the format guide and the Claude prompt', () => {
    for (const file of ['DM-IMPORT-FORMAT.md', 'CLAUDE-CAMPAIGN-PACK-PROMPT.md']) {
      const doc = readFileSync(join(process.cwd(), file), 'utf8');
      for (const word of ['menu', 'priceText', 'catalogRef', 'tableIds', 'limitedStock', 'tier']) expect(doc, `${file} ${word}`).toContain(word);
    }
  });
});
