import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { OverviewAbilities } from '../OverviewAbilities';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { allSkillBreakdowns } from '../../../../logic/skills';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const character: Character = {
  ...createCharacter('Roller'),
  level: 5,
  classes: [{ id: 'fighter', level: 5 }],
  abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 },
  skills: { perception: { proficient: true } },
};

describe('OverviewAbilities one-tap rolls (UX report P7)', () => {
  it('has a roll button on every ability, saving throw and skill', () => {
    render(<OverviewAbilities character={character} onChange={vi.fn()} />);
    expect(screen.getAllByRole('button', { name: /^Roll .+ check$/ })).toHaveLength(6 + 18);
    expect(screen.getAllByRole('button', { name: /^Roll \w+ saving throw$/ })).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Roll Sleight of Hand check' })).toBeInTheDocument();
  });

  it('rolls a skill in one tap with its bonus and shows the result with reroll chips', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // face 11
    render(<OverviewAbilities character={character} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception check' }));
    const bonus = allSkillBreakdowns(character).perception.total;
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(`Perception check: ${11 + bonus} (rolled 11)`);
    fireEvent.click(within(screen.getByTestId('roll-result-bar')).getByRole('button', { name: 'Advantage' }));
    expect(screen.getByRole('status')).toHaveTextContent('Advantage');
  });

  it('rolls a saving throw and an ability check with their own modifiers', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    render(<OverviewAbilities character={character} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Strength check' }));
    expect(screen.getByRole('status')).toHaveTextContent('Strength check: 14 (rolled 11)'); // 11 + 3
    fireEvent.click(screen.getByRole('button', { name: 'Roll Dexterity saving throw' }));
    expect(screen.getByRole('status')).toHaveTextContent('Dexterity saving throw: 13 (rolled 11)'); // 11 + 2
  });

  it('the dismiss button clears the result', () => {
    render(<OverviewAbilities character={character} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Stealth check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss roll result' }));
    expect(screen.queryByTestId('roll-result-bar')).toBeNull();
  });

  it('opens the dialog instead when manual dice are on', () => {
    localStorage.setItem('dnd-dice-entry-mode', 'manual');
    render(<OverviewAbilities character={character} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll Perception check' }));
    expect(screen.getByRole('dialog', { name: 'Perception check' })).toBeInTheDocument();
  });
});
