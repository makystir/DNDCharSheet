import { describe, expect, it } from 'vitest';
import { BACKGROUND_LIST, BACKGROUND_OPTION_B_GOLD, getBackground } from '../../data/backgrounds';
import type { Character, SkillId } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import { applyBackground } from '../backgrounds';
import { backgroundOpenItems } from '../creation-open-items';
import { toolProficiencyList } from '../tool-proficiencies';
import { originFeatHasPicks } from '../origin-feats';
import { BACKGROUNDS_GOLDEN, BACKGROUNDS_WITH_FEAT_PICKS } from './backgrounds-golden';

describe('the sixteen backgrounds (PHB 2024 Background Descriptions)', () => {
  it('has exactly the printed sixteen', () => {
    expect(BACKGROUNDS_GOLDEN).toHaveLength(16);
    expect(BACKGROUND_LIST.map((b) => b.id).sort()).toEqual(BACKGROUNDS_GOLDEN.map((b) => b.id).sort());
  });

  for (const row of BACKGROUNDS_GOLDEN) {
    describe(row.id, () => {
      const bg = getBackground(row.id);
      it('matches the printed abilities, feat, skills, tool and gold', () => {
        expect(bg?.abilities).toEqual(row.abilities);
        expect(bg?.originFeatId).toBe(row.feat);
        expect(bg?.skills).toEqual(row.skills);
        if ('fixed' in row.tool) {
          expect(bg?.tool.category).toBeUndefined();
          expect(bg?.tool.label).toBe(row.tool.fixed);
        } else {
          expect(bg?.tool.category).toBe(row.tool.category);
        }
        expect(bg?.equipment.packageGold).toBe(row.gpA);
        expect(BACKGROUND_OPTION_B_GOLD).toBe(50);
      });

      it('applies: skills, one stored tool name, the feat, and the A or B gold', () => {
        const [first, second] = row.abilities;
        const alloc = [{ ability: first, amount: 2 }, { ability: second, amount: 1 }] as never;
        const chosenTool = 'fixed' in row.tool ? undefined : row.tool.category === 'artisans-tools' ? "Smith's Tools" : row.tool.category === 'gaming-set' ? 'Dice Set' : 'Lute';
        const base = { ...createCharacter('T'), level: 1 } as Character;
        const a = applyBackground(base, row.id as never, { abilityAllocation: alloc, toolProficiency: chosenTool ?? bg?.tool.id, equipmentChoice: 'A' }, 0);
        const b = applyBackground(base, row.id as never, { abilityAllocation: alloc, toolProficiency: chosenTool ?? bg?.tool.id, equipmentChoice: 'B' }, 0);
        for (const skill of row.skills) expect(a.skills?.[skill as SkillId]?.proficient, skill).toBe(true);
        expect(a.advancement?.feats?.[0]).toMatchObject({ featId: row.feat, level: 0 });
        // One stored form for the tool: its display name (BG-08), and it shows in the Tools row once.
        const tool = 'fixed' in row.tool ? row.tool.fixed : chosenTool;
        expect(a.backgroundSelection?.toolProficiency).toBe(tool);
        expect(toolProficiencyList(a).filter((t) => t === tool)).toHaveLength(1);
        expect(a.coins?.gp).toBe(row.gpA);
        expect(b.coins?.gp).toBe(50);
      });

      it('owes its feat picks (and a category tool) until they are made', () => {
        const needsPicks = (BACKGROUNDS_WITH_FEAT_PICKS as readonly string[]).includes(row.id);
        expect(originFeatHasPicks(row.feat)).toBe(needsPicks);
        const ids = backgroundOpenItems(row.id, undefined).map((i) => i.id).sort();
        const expected = [...('fixed' in row.tool ? [] : ['background-tool']), ...(needsPicks ? ['background-feat-picks'] : [])].sort();
        expect(ids).toEqual(expected);
      });
    });
  }
});