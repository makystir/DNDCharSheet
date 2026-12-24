import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';

// G4: the Attacks card tells each weapon's controls what kind of attack it is, so a rider shows on the right attack only.
afterEach(cleanup);

const base = (): Character => ({
  ...createCharacter('Riders'),
  level: 9,
  abilities: { str: 16, dex: 14, con: 12, int: 10, wis: 16, cha: 10 },
});

describe('Attacks card riders by attack kind (G4)', () => {
  it('Great Weapon Master is offered on a Heavy weapon only', () => {
    const c: Character = {
      ...base(),
      classes: [{ id: 'fighter', level: 9 }],
      advancement: { feats: [{ featId: 'great-weapon-master', level: 4 }] } as Character['advancement'],
      inventory: [
        { id: 'ga', kind: 'weapon', catalogId: 'greataxe', quantity: 1 },
        { id: 'ls', kind: 'weapon', catalogId: 'longsword', quantity: 1 },
      ],
      equipped: { weaponItemIds: ['ga', 'ls'] },
    } as Character;
    render(<WeaponCards character={c} />);
    expect(screen.getAllByRole('checkbox', { name: /Great Weapon Master/ })).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Add +4 Great Weapon Master to Greataxe damage' })).toBeTruthy();
  });

  it('Lifedrinker is offered on the bonded pact weapon only', () => {
    const c: Character = {
      ...base(),
      classes: [{ id: 'warlock', level: 9 }],
      classChoices: { 'warlock.invocations': ['pact-of-the-blade', 'lifedrinker'] },
      inventory: [
        { id: 'sw', kind: 'weapon', catalogId: 'longsword', quantity: 1 },
        { id: 'dg', kind: 'weapon', catalogId: 'dagger', quantity: 1 },
      ],
      equipped: { weaponItemIds: ['sw', 'dg'], pactWeaponItemId: 'sw' },
    } as Character;
    render(<WeaponCards character={c} />);
    expect(screen.getAllByRole('checkbox', { name: /Lifedrinker/ })).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Add +1d6 Lifedrinker to Longsword damage' })).toBeTruthy();
  });

  it('Hand of Harm is offered on the Unarmed Strike row only', () => {
    const c: Character = {
      ...base(),
      classes: [{ id: 'monk', level: 9, subclassId: 'mercy' }],
      inventory: [{ id: 'qs', kind: 'weapon', catalogId: 'quarterstaff', quantity: 1 }],
      equipped: { weaponItemIds: ['qs'] },
    } as Character;
    render(<WeaponCards character={c} onChange={vi.fn()} />);
    const boxes = screen.getAllByRole('checkbox', { name: /Hand of Harm/ });
    expect(boxes).toHaveLength(1);
    expect(boxes[0]!.getAttribute('aria-label')).toBe('Add +1d8+3 Hand of Harm to Unarmed Strike damage');
    expect(within(screen.getByTestId('unarmed-strike-card')).getByRole('checkbox', { name: /Hand of Harm/ })).toBeTruthy();
  });
});
