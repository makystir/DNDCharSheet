// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import { characterCompleteness } from '../completeness';
import { FightingStyleSection } from '../../components/pages/advancement/FightingStyleSection';
import { AttunementCard } from '../../components/pages/AttunementCard';

/**
 * Mount tests (G-12): the anchor an item emits is an element id `fix-<anchor>` that really renders, for two cards the
 * static marker test only reads as source text.
 */
afterEach(cleanup);

describe('anchors resolve to rendered elements', () => {
  it('the Blessed Warrior cantrip picker carries the exact id the item points at', () => {
    const paladin = {
      ...createCharacter('Pal'),
      level: 2,
      classes: [{ id: 'paladin', level: 2 }],
      fightingStyleAlternatives: { paladin: { kind: 'blessed-warrior', cantrips: [] } },
    } as unknown as Character;
    const anchor = characterCompleteness(paladin).find((i) => i.id === 'fighting-style-cantrips:paladin')?.fix.anchor;
    expect(anchor).toBe('fighting-style-cantrips-paladin');
    const { container } = render(<FightingStyleSection character={paladin} onChange={() => undefined} />);
    expect(container.querySelector(`#fix-${anchor}`)).not.toBeNull();
  });

  it('the Attunement card carries the id the over-limit note points at', () => {
    const over = {
      ...createCharacter('Att'),
      level: 1,
      classes: [{ id: 'fighter', level: 1 }],
      inventory: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, kind: 'equipment' as const, name: `Ring ${n}`, quantity: 1, attuned: true })),
    } as unknown as Character;
    const anchor = characterCompleteness(over).find((i) => i.id === 'dangling:attunement-over-limit')?.fix.anchor;
    expect(anchor).toBe('attunement');
    const { container } = render(<AttunementCard character={over} nameOf={(item) => item.name ?? ''} onToggle={() => undefined} message={null} />);
    expect(container.querySelector(`#fix-${anchor}`)).not.toBeNull();
  });
});