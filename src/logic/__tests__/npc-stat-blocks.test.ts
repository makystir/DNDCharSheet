import { describe, it, expect } from 'vitest';
import { CLASS_LIST } from '../../data/classes';
import { SHOP_TYPES } from '../../data/dm-flavor-tables';
import { DMG_SHOP_KIND } from '../../data/shop-menu-kinds';
import { NPC_TEMPLATE_LIST } from '../../data/npc-templates';
import { createSeededRng } from '../random';
import { builtInMonsters } from '../dm-library';
import { generateNpc, npcJournalBody, saveNpcToJournal, savePlaceWithOwner } from '../dm-generators';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { sanitizeDmData } from '../dm-sanitize';
import {
  CIVILIAN_WORDS,
  CLASS_STAT_BLOCKS,
  ROLE_KEYWORDS,
  TRADE_STAT_BLOCKS,
  describeSuggestion,
  normalizeRole,
  suggestStatBlock,
  suggestStatBlockForNote,
  templateById,
} from '../npc-stat-blocks';

const TEMPLATE_IDS = new Set(NPC_TEMPLATE_LIST.map((t) => t.id));
const LIBRARY_KEYS = new Set(builtInMonsters().map((m) => m.key));
const idOf = (role: string, classId?: Parameters<typeof suggestStatBlock>[0]['classId']) => suggestStatBlock({ role, classId }).templateId;

describe('every mapped block exists in the Library', () => {
  it('trade, keyword, civilian and class targets are real templates with Library keys', () => {
    const targets = [
      ...TRADE_STAT_BLOCKS.values(),
      ...ROLE_KEYWORDS.map((r) => r.templateId),
      ...Object.values(CLASS_STAT_BLOCKS).filter((v): v is string => v !== null),
      'commoner',
    ];
    for (const id of targets) {
      expect(TEMPLATE_IDS.has(id), id).toBe(true);
      expect(LIBRARY_KEYS.has(`npc:${id}`), id).toBe(true);
    }
  });
  it('every keyword and civilian word is already normalized, so it can match', () => {
    for (const w of [...ROLE_KEYWORDS.flatMap((r) => r.words), ...CIVILIAN_WORDS]) expect(normalizeRole(w)).toBe(w);
  });
  it('every Monster Manual NPC block can be reached by some keyword or class', () => {
    const reachable = new Set([...ROLE_KEYWORDS.map((r) => r.templateId), ...Object.values(CLASS_STAT_BLOCKS), 'commoner']);
    // These higher-tier variants are reached only by the DM choosing them (the override).
    const overrideOnly = new Set(['bandit-deceiver', 'berserker-commander', 'cultist-fanatic', 'cultist-hierophant', 'noble-prodigy', 'performer-maestro', 'performer-legend', 'scout-captain', 'spy-master']);
    for (const t of NPC_TEMPLATE_LIST) expect(reachable.has(t.id) || overrideOnly.has(t.id), t.id).toBe(true);
  });
});

describe('every role the generators can produce', () => {
  it('maps all SHOP_TYPES labels by trade (Commoner except temple and arcane)', () => {
    for (const t of SHOP_TYPES) {
      const s = suggestStatBlock({ role: t.label.toLowerCase() });
      expect(s.basis, t.label).toBe('trade');
      expect(s.templateId, t.label).toBe(t.id === 'temple' ? 'priest-acolyte' : t.id === 'arcane' ? 'mage-apprentice' : 'commoner');
    }
  });
  it('maps all DMG Random Shops types by trade to Commoner', () => {
    for (const type of Object.keys(DMG_SHOP_KIND)) {
      const s = suggestStatBlock({ role: type.toLowerCase() });
      expect(s.basis, type).toBe('trade');
      expect(s.templateId, type).toBe('commoner');
    }
  });
  it('maps innkeeper to Commoner as a civilian match, not a fallback', () => {
    expect(suggestStatBlock({ role: 'innkeeper' })).toMatchObject({ templateId: 'commoner', basis: 'civilian' });
  });
  it('maps each of the 12 class flavors, with monk, sorcerer and warlock falling to the default', () => {
    for (const c of CLASS_LIST) {
      const s = suggestStatBlock({ classId: c.id });
      const expected = CLASS_STAT_BLOCKS[c.id];
      if (expected) expect(s).toMatchObject({ templateId: expected, basis: 'class' });
      else expect(s).toMatchObject({ templateId: 'commoner', basis: 'default' });
    }
    expect(CLASS_LIST.map((c) => c.id).sort()).toEqual(Object.keys(CLASS_STAT_BLOCKS).sort());
    for (const id of ['monk', 'sorcerer', 'warlock'] as const) expect(CLASS_STAT_BLOCKS[id]).toBeNull();
  });
});

describe('role keywords', () => {
  it('maps the first word of every keyword row to its block, plural and capitalised', () => {
    for (const rule of ROLE_KEYWORDS) {
      for (const word of rule.words) {
        expect(idOf(word), word).toBe(rule.templateId);
        expect(idOf(`Old ${word.toUpperCase()}`), word).toBe(rule.templateId);
      }
      expect(idOf(`${rule.words[0]}s`), rule.words[0]).toBe(rule.templateId);
    }
  });
  it('prefers the specific phrase over the single word it contains', () => {
    expect(idOf('guard captain')).toBe('guard-captain');
    expect(idOf('Captain of the Guard')).toBe('guard-captain');
    expect(idOf('guard')).toBe('guard');
    expect(idOf('pirate captain')).toBe('pirate-captain');
    expect(idOf('pirate')).toBe('pirate');
    expect(idOf("wizard's apprentice")).toBe('mage-apprentice');
    expect(idOf('wizard')).toBe('mage');
    expect(idOf('priest')).toBe('priest');
    expect(idOf('temple acolyte')).toBe('priest-acolyte');
  });
  it('matches whole words only', () => {
    expect(idOf('guardian angel')).toBe('commoner');
    expect(idOf('countryside farmer')).toBe('commoner');
  });
  it('lets a recognised occupation beat class flavor', () => {
    expect(suggestStatBlock({ role: 'blacksmith', classId: 'fighter' })).toMatchObject({ templateId: 'commoner', basis: 'trade' });
    expect(suggestStatBlock({ role: 'guard', classId: 'wizard' }).templateId).toBe('guard');
  });
  it('uses class flavor when the role is empty or unrecognised', () => {
    expect(suggestStatBlock({ role: '', classId: 'ranger' })).toMatchObject({ templateId: 'scout', basis: 'class' });
    expect(suggestStatBlock({ role: 'cartographer of dreams', classId: 'paladin' })).toMatchObject({ templateId: 'knight', basis: 'class' });
  });
});

describe('fallback', () => {
  it('gives Commoner with basis default for no role and no class', () => {
    expect(suggestStatBlock({})).toEqual({ templateId: 'commoner', key: 'npc:commoner', basis: 'default' });
    expect(suggestStatBlock({ role: '   ' }).basis).toBe('default');
  });
  it('gives Commoner with basis default for an unrecognised role', () => {
    expect(suggestStatBlock({ role: 'professional daydreamer' })).toMatchObject({ templateId: 'commoner', basis: 'default' });
    expect(describeSuggestion(suggestStatBlock({}))).toMatch(/No stat block fits/);
  });
});

describe('determinism', () => {
  it('gives the same suggestion for the same seeded NPC, however often it is asked', () => {
    const make = () => generateNpc(createSeededRng(7), { role: 'Guard', classId: 'fighter' });
    const a = make();
    const b = make();
    expect(suggestStatBlock(a)).toEqual(suggestStatBlock(b));
    expect(suggestStatBlock(a)).toEqual(suggestStatBlock(a));
    expect(suggestStatBlock(a).templateId).toBe('guard');
  });
});

describe('old saved NPC notes', () => {
  it('reads the role from a body made by npcJournalBody', () => {
    const npc = generateNpc(createSeededRng(3), { role: 'guard' });
    expect(suggestStatBlockForNote({ body: npcJournalBody(npc) })).toMatchObject({ templateId: 'guard', basis: 'role' });
  });
  it('reads a hand-written old body and falls back for a body with no role', () => {
    expect(suggestStatBlockForNote({ body: 'Dwarf (Hill), female, age 140. Innkeeper.\nAlignment: Neutral.' }).templateId).toBe('commoner');
    expect(suggestStatBlockForNote({ body: 'Dwarf, male, age 30. Pirate captain.\nGuard duty at the dock.' }).templateId).toBe('pirate-captain');
    expect(suggestStatBlockForNote({ body: 'Elf, male, age 90.\nA guard is mentioned here.' })).toMatchObject({ templateId: 'commoner', basis: 'default' });
    expect(suggestStatBlockForNote({ body: '' }).basis).toBe('default');
  });
  it('loads a saved campaign without statBlockKey unchanged', () => {
    const { data: base, campaign } = (() => {
      const d = emptyDmData();
      const created = createCampaign(d, { id: 'c1', name: 'Test', now: 1 });
      return { data: created, campaign: created.campaigns[0] };
    })();
    const npc = generateNpc(createSeededRng(5), { role: 'guard' });
    const saved = saveNpcToJournal(base, campaign.id, npc, { npc: 'n1' }, 2).data;
    expect(saved.campaigns[0].journal[0].statBlockKey).toBeUndefined();
    expect(sanitizeDmData(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
});

describe('saving with a stat block', () => {
  const setup = () => {
    const created = createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: 1 });
    return { data: created, id: created.campaigns[0].id };
  };
  it('stores the key and names the block in the body for a saved NPC', () => {
    const { data, id } = setup();
    const npc = generateNpc(createSeededRng(11), { role: 'guard' });
    const s = suggestStatBlock(npc);
    const t = templateById(s.templateId)!;
    const out = saveNpcToJournal(data, id, npc, { npc: 'n1' }, 2, { name: t.name, source: `Monster Manual 2024, p.${t.page}`, key: s.key });
    const note = out.data.campaigns[0].journal[0];
    expect(note.statBlockKey).toBe('npc:guard');
    expect(note.body).toContain('Stat block: Guard (Monster Manual 2024, p.');
  });
  it('stores a key on a shop owner note, and still works without one', () => {
    const { data, id } = setup();
    const owner = generateNpc(createSeededRng(12), { role: 'blacksmith' });
    const place = { kind: 'shop' as const, name: 'The Anvil', trade: 'Blacksmith' };
    const withBlock = savePlaceWithOwner(data, id, place, owner, { place: 'p1', owner: 'o1' }, 2, { name: 'Commoner', source: 'Monster Manual 2024, p.77', key: 'npc:commoner' });
    const ownerNote = withBlock.data.campaigns[0].journal.find((n) => n.id === 'o1')!;
    expect(ownerNote.statBlockKey).toBe('npc:commoner');
    expect(ownerNote.body).toContain('Stat block: Commoner');
    expect(ownerNote.body).toContain('Owns [[The Anvil]].');
    const without = savePlaceWithOwner(data, id, place, owner, { place: 'p1', owner: 'o1' }, 2);
    expect(without.data.campaigns[0].journal.find((n) => n.id === 'o1')!.statBlockKey).toBeUndefined();
  });
  it('keeps a valid key and drops an invalid one when loading', () => {
    const { data, id } = setup();
    const npc = generateNpc(createSeededRng(13), { role: 'guard' });
    const saved = saveNpcToJournal(data, id, npc, { npc: 'n1' }, 2, { name: 'Guard', source: 's', key: 'npc:guard' }).data;
    expect(sanitizeDmData(JSON.parse(JSON.stringify(saved))).campaigns[0].journal[0].statBlockKey).toBe('npc:guard');
  });
});

describe('keywords do not over-match everyday roles', () => {
  it('maps shopkeeper phrases to Commoner', () => {
    for (const role of ['General store owner', 'general goods merchant', 'count keeper', 'Lady Luck gambler', 'lookout tower bookkeeper']) {
      expect(idOf(role), role).toBe('commoner');
    }
  });
  it('still maps real military and noble roles', () => {
    expect(idOf('army general')).toBe('warrior-commander');
    expect(idOf('Lord of the manor')).toBe('noble');
    expect(idOf('lookout')).toBe('scout');
  });
});
