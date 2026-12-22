import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AlliesCard } from '../AlliesCard';
import { createCharacter } from '../../../storage/character-store';
import { fixLink } from '../../pages/fix-link';
import { characterCompleteness } from '../../../logic/completeness';
import type { Character } from '../../../types/character';
import { rangerCharacter } from '../../companions/__tests__/helpers';
import { hasCompanionRecords } from '../../../logic/companion-presence';

describe('AlliesCard empty state', () => {
  it('says "No companions. Add one" with a link to the Companions page when nobody is tracked', () => {
    render(<AlliesCard character={createCharacter('Solo')} onChange={vi.fn()} />);
    const empty = screen.getByTestId('allies-empty');
    expect(empty).toHaveTextContent('No companions. Add one');
    expect(screen.getByRole('link', { name: 'Add one' })).toHaveAttribute('href', '#companions/creatures');
    expect(screen.getByRole('link', { name: 'Add one' })).toHaveAttribute('title', 'Add a companion, mount or hireling');
  });
  it('shows the list, not the empty line, once a hireling exists', () => {
    const c = { ...createCharacter('Boss'), hirelings: [{ id: 'h1', name: 'Smith', kind: 'skilled' as const, units: 1 }] };
    render(<AlliesCard character={c} onChange={vi.fn()} />);
    expect(screen.queryByTestId('allies-empty')).toBeNull();
    expect(screen.getByRole('list', { name: 'Allies' })).toHaveTextContent('Smith');
  });
});

describe('hasCompanionRecords', () => {
  it('is false for none and true for each kind of record', () => {
    const base = createCharacter('A');
    expect(hasCompanionRecords(base)).toBe(false);
    expect(hasCompanionRecords(undefined)).toBe(false);
    expect(hasCompanionRecords({ ...base, hirelings: [{ id: 'h', name: 'H', kind: 'skilled', units: 1 }] })).toBe(true);
    expect(hasCompanionRecords({ ...base, npcPartyMembers: [{ id: 'n', name: 'N' }] })).toBe(true);
    expect(hasCompanionRecords({ ...base, companions: [{ id: 'c', creatureId: 'wolf', origin: 'pet' }] })).toBe(true);
  });
});

describe('Assistant suggestions still open the hidden Companions page', () => {
  it('a Beast Master with no companion has a to do item whose link opens Companions, while the nav item is hidden', () => {
    const character = { ...rangerCharacter(3), classes: [{ id: 'ranger', level: 3, subclassId: 'beastMaster', skillChoices: ['animalHandling', 'athletics', 'insight'] }] } as Character;
    expect(hasCompanionRecords(character)).toBe(false);
    const item = characterCompleteness(character).find((i) => i.id === 'primal-companion');
    expect(item).toBeDefined();
    expect(fixLink(item!.fix)).toEqual({ href: '#companions/creatures', text: 'Add on Companions' });
  });
});