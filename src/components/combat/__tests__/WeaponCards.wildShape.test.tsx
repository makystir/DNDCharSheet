import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { WeaponCards } from '../WeaponCards';
import { createCharacter } from '../../../storage/character-store';
import { startFeatureEffect } from '../../../logic/feature-active';
import type { Character } from '../../../types/character';
import type { SubclassId } from '../../../data/classes';

afterEach(cleanup);

function druid(level: number, subclassId?: SubclassId, over: Partial<Character> = {}, active = true): Character {
  let c = {
    ...createCharacter('Moss'),
    level,
    classes: [{ id: 'druid', level, ...(subclassId ? { subclassId } : {}) }],
    abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 10 },
    ...over,
  } as Character;
  if (active) c = startFeatureEffect(c, 'druid/wild-shape', 'ws1').character;
  return c;
}

describe('Attacks card: Wild Shape Beast attacks (G8, A5)', () => {
  it('shows nothing while Wild Shape is not running, and for a non-Druid', () => {
    render(<WeaponCards character={druid(5, undefined, { wildShapeForm: 'wolf' }, false)} onChange={vi.fn()} />);
    expect(screen.queryByTestId('wild-shape-form')).toBeNull();
    expect(screen.queryByTestId('wild-shape-todo')).toBeNull();
  });

  it('asks for the form with a To do line, and saves the choice', () => {
    const onChange = vi.fn();
    render(<WeaponCards character={druid(4)} onChange={onChange} />);
    const todo = screen.getByTestId('wild-shape-todo');
    expect(todo).toHaveTextContent(/To do: choose the Beast form/);
    fireEvent.change(within(todo).getByLabelText('Beast form'), { target: { value: 'wolf' } });
    expect((onChange.mock.calls[0][0] as Character).wildShapeForm).toBe('wolf');
  });

  it('lists the Wolf bite with the stat block bonus and damage as breakdowns', () => {
    render(<WeaponCards character={druid(4, undefined, { wildShapeForm: 'wolf' })} onChange={vi.fn()} />);
    const row = screen.getByTestId('beast-attack-wolf-bite');
    expect(row).toHaveTextContent('Wolf: Bite');
    expect(within(row).getByLabelText(/Wolf: Bite attack bonus/)).toHaveTextContent('+4');
    expect(within(row).getByLabelText(/Wolf: Bite damage/)).toHaveTextContent('1d6+2 piercing');
    expect(within(row).getByRole('button', { name: 'Roll attack with Wolf: Bite' })).toBeInTheDocument();
    expect(row).toHaveTextContent('Prone');
    const form = screen.getByTestId('wild-shape-form');
    // 4 Temporary Hit Points per Druid level 4, Wolf AC 12.
    expect(within(form).getByLabelText(/Temporary Hit Points from assuming the form/)).toHaveTextContent('4');
    expect(within(form).getByLabelText(/Armor Class in the form/)).toHaveTextContent('12');
  });

  it('shows one row per attack and the Multiattack line for the Brown Bear', () => {
    render(<WeaponCards character={druid(8, undefined, { wildShapeForm: 'brown-bear' })} onChange={vi.fn()} />);
    expect(screen.getByTestId('beast-attack-brown-bear-bite')).toBeInTheDocument();
    expect(screen.getByTestId('beast-attack-brown-bear-claw')).toBeInTheDocument();
    expect(screen.getByTestId('wild-shape-form')).toHaveTextContent('Multiattack: One Bite attack and one Claw attack.');
  });

  it('a Moon Druid gets 3x Temporary Hit Points, the 13 + Wisdom AC, and the Lunar Radiance note at level 6', () => {
    render(<WeaponCards character={druid(6, 'moon', { wildShapeForm: 'polar-bear' })} onChange={vi.fn()} />);
    const form = screen.getByTestId('wild-shape-form');
    expect(within(form).getByLabelText(/Temporary Hit Points from assuming the form/)).toHaveTextContent('18');
    expect(within(form).getByLabelText(/Armor Class in the form/)).toHaveTextContent('16');
    expect(form).toHaveTextContent(/Lunar Radiance/);
  });

  it('offers Primal Strike as a rider on a Beast attack at Druid level 7', () => {
    render(<WeaponCards character={druid(7, undefined, { wildShapeForm: 'wolf' })} onChange={vi.fn()} />);
    const row = screen.getByTestId('beast-attack-wolf-bite');
    expect(within(row).getByLabelText(/Add \+1d8 Primal Strike to Wolf: Bite damage/)).toBeInTheDocument();
    expect(within(row).queryByLabelText(/Sneak Attack/)).toBeNull();
  });
});
