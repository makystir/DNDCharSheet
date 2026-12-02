import { describe, it, expect } from 'vitest';
import { combatantFromSidekick } from '../dm-sidekick';
import { usableCreatures } from '../dm-encounter';
import { sidekickEligibility, sidekickStatAdjustment } from '../sidekick';
import { CREATURE_LIST } from '../../data/creatures';
import { GROUP_PATRONS, patronText } from '../../data/tasha-patrons';

const eligible = usableCreatures().filter((c) => sidekickEligibility(c, 'warrior').eligible);

describe('combatantFromSidekick', () => {
  it('there are creatures to choose from', () => {
    expect(eligible.length).toBeGreaterThan(0);
  });
  it('keeps the stat block AC, uses the typed HP, makes Death Saving Throws and carries no XP', () => {
    const cr = eligible[0];
    const r = combatantFromSidekick({ creature: cr, classId: 'warrior', level: 5, hpMax: 33 }, 'x');
    if (!r.ok) throw new Error(r.error);
    const c = r.combatant;
    expect(c.ac).toBe(cr.ac);
    expect(c.hp).toMatchObject({ max: 33, hp: 33 });
    expect(c.diesLikeCharacter).toBe(true);
    expect(c.xp).toBeUndefined();
    expect(c.cr).toBeUndefined();
    expect(c.xpCounts).toBe(false);
    expect(c.name).toBe(`${cr.name}, Warrior 5`);
    expect(c.sourceLabel).toMatch(/^Warrior 5 sidekick: /);
    expect(c.notes).toContain('Proficiency bonus +3');
    const adj = sidekickStatAdjustment(cr, 'warrior', 5);
    if (adj && adj.delta > 0) expect(c.notes).toContain(`Add +${adj.delta}`);
  });
  it('refuses a creature above CR 1/2 and clamps the level', () => {
    const big = usableCreatures().find((c) => !sidekickEligibility(c).eligible);
    if (big) expect(combatantFromSidekick({ creature: big, classId: 'warrior', level: 1, hpMax: 5 }, 'y').ok).toBe(false);
    const r = combatantFromSidekick({ creature: eligible[0], classId: 'warrior', level: 99, hpMax: 0 }, 'z');
    expect(r.ok && r.combatant.name.endsWith('Warrior 20')).toBe(true);
    expect(r.ok && r.combatant.hp.max).toBe(1);
  });
  it('the Expert and Spellcaster need a spoken language', () => {
    const mute = CREATURE_LIST.find((c) => sidekickEligibility(c).eligible && !sidekickEligibility(c, 'expert').eligible);
    if (mute) expect(combatantFromSidekick({ creature: mute, classId: 'expert', level: 1, hpMax: 5 }, 'w').ok).toBe(false);
  });
});

describe('group patrons data', () => {
  it('has the eight patrons of Tasha\'s ch.2, each with six quests', () => {
    expect(GROUP_PATRONS.map((p) => p.name)).toEqual([
      'Academy', 'Ancient Being', 'Aristocrat', 'Criminal Syndicate', 'Guild', 'Military Force', 'Religious Order', 'Sovereign',
    ]);
    for (const p of GROUP_PATRONS) {
      expect(p.quests).toHaveLength(6);
      expect(p.intro.length).toBeGreaterThan(0);
      // No OCR word breaks left ("i n", "l ", "gui ld").
      for (const t of [...p.intro, ...p.quests.map((q) => q.text)]) expect(t).not.toMatch(/\b(i|l) [a-z]{2,}|\u00ad|\s{2}/);
    }
    expect(patronText(GROUP_PATRONS[0])).toContain('1. Aberrant Zoology.');
  });
});
