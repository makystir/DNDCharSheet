import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, fireEvent, screen, cleanup } from '@testing-library/react';
import { MagicalDiscoveriesCard } from '../MagicalDiscoveriesCard';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { SPELL_CATALOG } from '../../../../data/spells';
import { characterCompleteness } from '../../../../logic/completeness';

// PHB 2024 College of Lore, Magical Discoveries: two spells from the Cleric, Druid or Wizard lists, always prepared.
afterEach(cleanup);
let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <MagicalDiscoveriesCard character={character} onChange={update} />;
}
const lvl1 = SPELL_CATALOG.filter((s) => s.level === 1 && (s.classes as readonly string[]).some((c) => ['cleric', 'druid', 'wizard'].includes(c)));
const lore = (over: Partial<Character> = {}): Character => ({
  ...createCharacter('Lyra'),
  level: 6,
  classes: [{ id: 'bard', level: 6, subclassId: 'lore' } as never],
  ...over,
});
const pick = (i: number) => document.getElementById(`discoveries-pick-${i}`) as HTMLSelectElement;

describe('MagicalDiscoveriesCard', () => {
  it('renders nothing without College of Lore at Bard 6', () => {
    const { container } = render(<Harness initial={lore({ classes: [{ id: 'bard', level: 6, subclassId: 'valor' }] as never })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('disables a duplicate with its source and saving both clears the owed item', () => {
    const start = lore({ spellcasting: { byClass: { bard: { prepared: [lvl1[0].id] } } } as never });
    expect(characterCompleteness(start).some((i) => i.id === 'magical-discoveries')).toBe(true);
    render(<Harness initial={start} />);
    expect(document.getElementById('fix-magical-discoveries')).not.toBeNull();
    const dup = Array.from(pick(0).options).find((o) => o.value === lvl1[0].id)!;
    expect(dup.disabled).toBe(true);
    expect(dup.textContent).toMatch(/already granted by your Bard spells/);
    expect(pick(1)).toBeDisabled();
    fireEvent.change(pick(0), { target: { value: lvl1[1].id } });
    fireEvent.change(pick(1), { target: { value: lvl1[2].id } });
    expect(latest.spellcasting?.magicalDiscoveries).toEqual([lvl1[1].id, lvl1[2].id]);
    expect(characterCompleteness(latest).some((i) => i.id === 'magical-discoveries')).toBe(false);
    expect(pick(0)).toBeDisabled();
    expect(screen.getByTestId('discoveries-locked')).toBeInTheDocument();
  });
});