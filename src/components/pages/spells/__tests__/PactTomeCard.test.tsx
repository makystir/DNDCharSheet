import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { PactTomeCard } from '../PactTomeCard';
import { SpellsPage } from '../../SpellsPage';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { openMoreChoices } from '../../../../test-utils/render-helpers';
import { characterCompleteness } from '../../../../logic/completeness';
import { pactTomeCantripPool, pactTomeRitualPool } from '../../../../logic/pact-tome';

let latest: Character;
function Harness({ initial }: { initial: Character }) {
  const [character, setCharacter] = useState(initial);
  const update = (next: Character) => {
    latest = next;
    setCharacter(next);
  };
  return <PactTomeCard character={character} onChange={update} />;
}

const warlock = (invocations: string[]): Character => ({
  ...createCharacter('Hex'),
  level: 3,
  classes: [{ id: 'warlock', level: 3 }],
  classChoices: { 'warlock.invocations': invocations },
});

const itemIds = (c: Character) => characterCompleteness(c).map((i) => i.id);

describe('PactTomeCard', () => {
  it('renders only for a Warlock with the Pact of the Tome invocation', () => {
    const { container } = render(<Harness initial={warlock(['pact-of-the-chain'])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('carries the fix anchor and the PHB citation', () => {
    render(<Harness initial={warlock(['pact-of-the-tome'])} />);
    expect(document.getElementById('fix-pact-of-the-tome')).not.toBeNull();
    expect(screen.getByText(/PHB 2024 "Pact of the Tome" \(p\.156\)/)).toBeInTheDocument();
  });

  it('writes the picks, caps them at 3 cantrips and 2 Ritual spells, and clears the model item', () => {
    const start = warlock(['pact-of-the-tome']);
    expect(itemIds(start)).toContain('pact-of-the-tome');
    render(<Harness initial={start} />);
    const cantrips = pactTomeCantripPool().slice(0, 4);
    const rituals = pactTomeRitualPool().slice(0, 3);
    for (const s of cantrips.slice(0, 3)) fireEvent.click(screen.getByRole('checkbox', { name: s.name }));
    // The fold closes once all three are chosen.
    openMoreChoices(/cantrips/);
    // The fourth cantrip is not selectable at the cap.
    expect(screen.getByRole('checkbox', { name: cantrips[3].name })).toBeDisabled();
    for (const s of rituals.slice(0, 2)) fireEvent.click(screen.getByRole('checkbox', { name: s.name }));
    openMoreChoices(/rituals/);
    expect(screen.getByRole('checkbox', { name: rituals[2].name })).toBeDisabled();
    expect(latest.spellcasting?.pactTome).toEqual({
      cantrips: cantrips.slice(0, 3).map((s) => s.id),
      rituals: rituals.slice(0, 2).map((s) => s.id),
    });
    expect(itemIds(latest)).not.toContain('pact-of-the-tome');
  });

  it('shows only the chosen picks when complete and opens each fold with a To do badge when a pick is owed', () => {
    const cantrips = pactTomeCantripPool().slice(0, 3);
    const rituals = pactTomeRitualPool().slice(0, 1);
    const start = warlock(['pact-of-the-tome']);
    render(<Harness initial={{ ...start, spellcasting: { pactTome: { cantrips: cantrips.map((s) => s.id), rituals: rituals.map((s) => s.id) } } }} />);
    // Cantrips are complete: only the three chosen rows show and the fold is closed.
    expect(screen.getByRole('button', { name: /^More cantrips you can add/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('checkbox', { name: cantrips[0].name })).toHaveLength(1);
    expect(screen.queryByRole('checkbox', { name: pactTomeCantripPool()[3].name })).toBeNull();
    // One ritual is still owed: that fold is open and shows the badge.
    const rituals2 = screen.getByRole('button', { name: /^More rituals you can add/ });
    expect(rituals2).toHaveAttribute('aria-expanded', 'true');
    expect(rituals2).toHaveTextContent('To do');
  });
  it('unchecking a pick reopens the model item', () => {
    const start = warlock(['pact-of-the-tome']);
    const cantrips = pactTomeCantripPool().slice(0, 3);
    const rituals = pactTomeRitualPool().slice(0, 2);
    const full: Character = {
      ...start,
      spellcasting: { pactTome: { cantrips: cantrips.map((s) => s.id), rituals: rituals.map((s) => s.id) } },
    };
    expect(itemIds(full)).not.toContain('pact-of-the-tome');
    render(<Harness initial={full} />);
    fireEvent.click(screen.getByRole('checkbox', { name: cantrips[0].name }));
    expect(itemIds(latest)).toContain('pact-of-the-tome');
  });
});

describe('SpellsPage with the Pact of the Tome', () => {
  it('shows the card on the Prepared tab for a Warlock with the invocation, and not otherwise', () => {
    const { unmount } = render(
      <SpellsPage character={warlock(['pact-of-the-tome'])} onChange={() => {}} subTab="prepared" />,
    );
    expect(document.getElementById('fix-pact-of-the-tome')).not.toBeNull();
    unmount();
    render(<SpellsPage character={warlock([])} onChange={() => {}} subTab="prepared" />);
    expect(document.getElementById('fix-pact-of-the-tome')).toBeNull();
  });
});
