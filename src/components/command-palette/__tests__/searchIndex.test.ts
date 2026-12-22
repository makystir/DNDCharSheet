import { describe, it, expect } from 'vitest';
import { buildSearchIndex, searchEntities, MAX_DM_RESULTS_PER_TYPE } from '../searchIndex';
import { buildCharacterEntities } from '../characterIndex';
import { getSpell } from '../../../data/spells';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

/** A blank, class-less (non-caster) character. */
function nonCaster(): Character {
  return createCharacter();
}

/** A full-caster character (Wizard). */
function caster(): Character {
  return { ...createCharacter(), level: 3, classes: [{ id: 'wizard', level: 3 }] };
}

describe('buildSearchIndex — page entries', () => {
  it('includes a "Go to <page>" command for every unconditional page', () => {
    const index = buildSearchIndex(nonCaster());
    const pageNames = index
      .filter((e) => e.displayData.type === 'page')
      .map((e) => e.name);
    expect(pageNames).toEqual(
      expect.arrayContaining([
        'Go to Character',
        'Go to Combat',
        'Go to Inventory',
        'Go to Level Up',
        'Go to Companions',
        'Go to Settings',
      ]),
    );
  });

  it('gates the Spells page command on isSpellcaster (hidden for a non-caster)', () => {
    const index = buildSearchIndex(nonCaster());
    const hasSpells = index.some(
      (e) => e.displayData.type === 'page' && e.displayData.page === 'spells',
    );
    expect(hasSpells).toBe(false);
  });

  it('offers the Spells page command for a spellcaster', () => {
    const index = buildSearchIndex(caster());
    const spells = index.find(
      (e) => e.displayData.type === 'page' && e.displayData.page === 'spells',
    );
    expect(spells).toBeDefined();
    expect(spells!.name).toBe('Go to Spells');
  });

  it('with no character still offers the unconditional pages but not Spells', () => {
    const index = buildSearchIndex(undefined);
    const spells = index.some(
      (e) => e.displayData.type === 'page' && e.displayData.page === 'spells',
    );
    expect(spells).toBe(false);
    expect(index.some((e) => e.id === 'page-character')).toBe(true);
  });
});

describe('buildSearchIndex — actions and conditions', () => {
  it('includes app actions', () => {
    const index = buildSearchIndex(nonCaster());
    const actions = index.filter((e) => e.displayData.type === 'action').map((e) => e.id);
    expect(actions).toEqual(
      expect.arrayContaining([
        'action-toggle-theme',
        'action-manage-characters',
        'action-open-settings',
      ]),
    );
  });

  it('offers the rest, undo, redeem and roll actions when a character is loaded (UX report P9, P10, P14, P25)', () => {
    const actions = buildSearchIndex(nonCaster())
      .filter((e) => e.displayData.type === 'action')
      .map((e) => (e.displayData.type === 'action' ? e.displayData.action : ''));
    expect(actions).toEqual(
      expect.arrayContaining(['short-rest', 'long-rest', 'undo', 'redeem-code', 'roll-check', 'roll-history', 'add-companion']),
    );
  });

  it('leaves the character actions out when no character is loaded and in Dungeon Master mode', () => {
    const names = (index: ReturnType<typeof buildSearchIndex>) =>
      index.filter((e) => e.displayData.type === 'action').map((e) => e.id);
    expect(names(buildSearchIndex(undefined))).not.toContain('action-short-rest');
    expect(names(buildSearchIndex(nonCaster(), true))).not.toContain('action-short-rest');
  });

  it('finds a rest by searching for it', () => {
    const result = searchEntities(buildSearchIndex(nonCaster()), 'long rest');
    const actions = result.groups.find((g) => g.type === 'action');
    expect(actions?.entries.some((e) => e.entity.id === 'action-long-rest')).toBe(true);
  });
  it('includes condition reference entries', () => {
    const index = buildSearchIndex(nonCaster());
    const conditions = index.filter((e) => e.displayData.type === 'condition');
    expect(conditions.length).toBeGreaterThan(0);
    expect(conditions.some((e) => e.id === 'condition-prone')).toBe(true);
  });
});

describe('searchEntities', () => {
  it('returns no groups for an empty query', () => {
    const index = buildSearchIndex(caster());
    const result = searchEntities(index, '   ');
    expect(result.totalCount).toBe(0);
    expect(result.groups).toEqual([]);
  });

  it('finds a page command by fuzzy query and groups it under Pages', () => {
    const index = buildSearchIndex(caster());
    const result = searchEntities(index, 'spells');
    const pageGroup = result.groups.find((g) => g.type === 'page');
    expect(pageGroup).toBeDefined();
    expect(pageGroup!.entries.some((e) => e.entity.displayData.type === 'page')).toBe(true);
  });

  it('does not surface a Spells page result for a non-caster', () => {
    const index = buildSearchIndex(nonCaster());
    const result = searchEntities(index, 'spells');
    const found = result.groups
      .flatMap((g) => g.entries)
      .some(
        (e) => e.entity.displayData.type === 'page' && e.entity.displayData.page === 'spells',
      );
    expect(found).toBe(false);
  });
});
describe('character-bound entries (FEAT-007)', () => {
  function sheet(): Character {
    return {
      ...createCharacter('Tester'),
      level: 5,
      classes: [{ id: 'rogue', level: 5 }],
      spellcasting: { byClass: { wizard: { cantrips: [], prepared: ['counterspell'], spellbook: ['counterspell'] } } },
      advancement: { feats: [{ featId: 'lucky', level: 4 }] },
      inventory: [{ id: 'i1', kind: 'equipment', catalogId: 'rope', quantity: 1 }],
      playerNotes: [{ id: 'n1', text: 'Hilda the innkeeper hides a silver key', at: 5 }],
    };
  }
  const find = (query: string) => {
    const character = sheet();
    return searchEntities(buildSearchIndex(character, false, [], buildCharacterEntities(character)), query);
  };

  it('finds a known spell and opens its full effect text', () => {
    const hit = find('counterspell').groups.find((g) => g.type === 'spell')?.entries[0].entity;
    expect(hit?.name).toBe('Counterspell');
    const data = hit?.displayData;
    expect(data?.type).toBe('character-entity');
    if (data?.type === 'character-entity') {
      const effect = data.sections.find((s) => s.label === 'Effect')?.text ?? '';
      expect(effect).toBe(getSpell('counterspell')?.effect);
      expect(effect.endsWith('…')).toBe(false);
    }
  });

  it('finds a class feature, a feat, an item and a note by text', () => {
    expect(find('sneak attack').groups.some((g) => g.type === 'feature')).toBe(true);
    expect(find('lucky').groups.some((g) => g.type === 'feat')).toBe(true);
    expect(find('rope').groups.some((g) => g.type === 'item')).toBe(true);
    const note = find('silver key').groups.find((g) => g.type === 'note');
    expect(note?.entries[0].entity.id).toBe('character-note-n1');
  });

  it('does not index spells the character does not know (Spells > Browse covers the catalog)', () => {
    expect(find('fireball').groups.some((g) => g.type === 'spell')).toBe(false);
  });

  it('caps each character type and leaves the entries out in the Dungeon Master workspace', () => {
    const many: Character = {
      ...sheet(),
      playerNotes: Array.from({ length: 20 }, (_, i) => ({ id: 'n' + i, text: 'dragon clue ' + i, at: i })),
    };
    const index = buildSearchIndex(many, false, [], buildCharacterEntities(many));
    expect(searchEntities(index, 'dragon').groups.find((g) => g.type === 'note')?.entries).toHaveLength(MAX_DM_RESULTS_PER_TYPE);
    const dm = buildSearchIndex(many, true, [], buildCharacterEntities(many));
    expect(dm.some((e) => e.type === 'note')).toBe(false);
  });

  it('offers an Add a note action for a character', () => {
    expect(buildSearchIndex(sheet()).some((e) => e.id === 'action-add-note')).toBe(true);
  });
});

describe('buildSearchIndex: the hidden Companions page stays discoverable', () => {
  it('offers the Add a companion, mount or hireling action and the Companions page to a character with none', () => {
    const index = buildSearchIndex(nonCaster());
    expect(index.find((e) => e.id === 'action-add-companion')?.name).toBe('Add a companion, mount or hireling');
    expect(index.find((e) => e.id === 'page-companions')?.name).toBe('Go to Companions');
  });
  it('finds both by searching for companion, mount or hireling', () => {
    const index = buildSearchIndex(nonCaster());
    for (const query of ['companion', 'mount', 'hireling']) {
      const ids = searchEntities(index, query).groups.flatMap((g) => g.entries.map((e) => e.entity.id));
      expect(ids, query).toContain('action-add-companion');
      expect(ids, query).toContain('page-companions');
    }
  });
  it('leaves the action out in Dungeon Master mode', () => {
    expect(buildSearchIndex(nonCaster(), true).map((e) => e.id)).not.toContain('action-add-companion');
  });
});
