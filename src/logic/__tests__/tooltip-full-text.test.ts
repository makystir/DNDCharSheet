import { describe, it, expect } from 'vitest';
import { SPELL_CATALOG } from '../../data/spells';
import { FEAT_CATALOG } from '../../data/feats';
import { resolveFeatTooltip, resolveSpellTooltip } from '../tooltip-content';
import type { TooltipContent } from '../tooltip-content';
/** T1: tooltips show the FULL catalog text, never the ~150 character summary. */
const section = (tip: TooltipContent | null, label: string): string =>
  tip?.sections.find((s) => s.label === label)?.text ?? '';
describe('full-text tooltips (T1)', () => {
  it('shows the full effect text for every catalog spell, with no summary ellipsis', () => {
    for (const spell of SPELL_CATALOG) {
      const text = section(resolveSpellTooltip(spell.id), 'Effect');
      expect(text, spell.id).toBe(spell.effect);
      // A summary only differs from the effect when it was cut; then the tooltip must not show it.
      if (spell.description.endsWith('…')) expect(text, spell.id).not.toBe(spell.description);
    }
  });
  it('keeps the higher-level text for Fireball and Cure Wounds, and the cantrip upgrade for Fire Bolt', () => {
    expect(section(resolveSpellTooltip('fireball'), 'Effect')).toContain('Using a Higher-Level Spell Slot');
    expect(section(resolveSpellTooltip('cure-wounds'), 'Effect')).toContain('Using a Higher-Level Spell Slot');
    expect(section(resolveSpellTooltip('fire-bolt'), 'Effect')).toContain('Cantrip Upgrade');
  });
  it('shows the full benefit text of every feat', () => {
    for (const feat of Object.values(FEAT_CATALOG)) {
      expect(section(resolveFeatTooltip(feat.id), 'Benefit'), feat.id).toBe(feat.effect);
    }
  });
});
