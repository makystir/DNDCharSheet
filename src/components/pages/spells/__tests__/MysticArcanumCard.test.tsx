import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MysticArcanumCard } from '../MysticArcanumCard';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { arcanumSpellOptions } from '../../../../logic/mystic-arcanum';
import { characterCompleteness } from '../../../../logic/completeness';

// PHB 2024 "Warlock: Mystic Arcanum" (Docs/PlayersHandbook.md L6886-6894).
afterEach(cleanup);

let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  return (
    <MysticArcanumCard
      character={character}
      onChange={(next) => {
        latest = next;
        setCharacter(next);
      }}
    />
  );
}

const six = arcanumSpellOptions(6);
const warlock = (extra: Partial<Character> = {}): Character => ({
  ...createCharacter('Hex'),
  level: 11,
  classes: [{ id: 'warlock', level: 11 }],
  ...extra,
});
const owed = (c: Character) => characterCompleteness(c).filter((i) => i.id.startsWith('mystic-arcanum:'));

describe('MysticArcanumCard', () => {
  it('folds the other spells once the level 6 pick is made, and opens the fold with a To do badge while it is owed', () => {
    const owedRender = render(<Harness initial={warlock()} />);
    const open = screen.getByRole('button', { name: /^More level 6 spells you can choose/ });
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(open).toHaveTextContent('To do');
    owedRender.unmount();
    const pick = six[0];
    render(<Harness initial={warlock({ spellcasting: { mysticArcana: { 6: pick.id } } as never })} />);
    expect(screen.getByRole('button', { name: /^More level 6 spells you can choose/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('checkbox', { name: new RegExp(`^${pick.name}`) })).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Level 6 arcanum expended' })).toBeEnabled();
  });
  it('renders nothing below Warlock 11 and carries the fix anchor otherwise', () => {
    const none = render(<Harness initial={{ ...warlock(), level: 10, classes: [{ id: 'warlock', level: 10 }] }} />);
    expect(none.container).toBeEmptyDOMElement();
    none.unmount();
    render(<Harness initial={warlock()} />);
    expect(document.getElementById('fix-mystic-arcanum')).not.toBeNull();
  });

  it('shows the options, disables a spell another source grants with that source, and saving clears the owed item', () => {
    const held = six[0];
    const start = warlock({ spellcasting: { byClass: { warlock: { prepared: [held.id] } } } as never });
    expect(owed(start)).toHaveLength(1);
    render(<Harness initial={start} />);
    expect(screen.getByRole('checkbox', { name: new RegExp(`^${held.name}.*already granted by your Warlock spells`) })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`^${six[1].name}`) }));
    expect(latest.spellcasting?.mysticArcana).toEqual({ 6: six[1].id });
    expect(owed(latest)).toHaveLength(0);
  });

  it('tracks the free cast with the Expended box, enabled only once a spell is chosen', () => {
    render(<Harness initial={warlock()} />);
    const box = screen.getByRole('checkbox', { name: 'Level 6 arcanum expended' });
    expect(box).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(`^${six[0].name}`) }));
    expect(box).toBeEnabled();
    fireEvent.click(box);
    expect(latest.spellcasting?.mysticArcanaExpended).toEqual({ 6: true });
  });
});
