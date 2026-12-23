import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { ABILITIES } from '../../../types/character';
import { getBackground } from '../../../data/backgrounds';
import { classEquipmentOptions } from '../../../logic/starting-equipment';
import { chooseSpecies, completeFeatures, pickClassSkills, chooseBackground } from './wizard-test-helpers';

function next() {
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
}

/** Walk the wizard to the Equipment step for the given class (acolyte + human). */
function toEquipment(classId: string, bgId = 'acolyte', increases: [string, string][] = [['Intelligence', '2'], ['Wisdom', '1']], speciesId = 'human') {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Tester' } });
  next();
  chooseBackground(bgId);
  for (const [ability, amount] of increases) {
    fireEvent.change(screen.getByLabelText(`${ability} background increase`), { target: { value: amount } });
  }
  next(); // Background -> Species
  chooseSpecies(speciesId);
  next(); // Skills
  pickClassSkills();
  next(); // Ability Scores
  const names: Record<string, string> = {
    str: 'Strength',
    dex: 'Dexterity',
    con: 'Constitution',
    int: 'Intelligence',
    wis: 'Wisdom',
    cha: 'Charisma',
  };
  ABILITIES.forEach((a, i) => {
    fireEvent.change(screen.getByLabelText(`${names[a]} score assignment`), {
      target: { value: String(i) },
    });
  });
  // Class Features (Fighter, Rogue, ...) come before Equipment: make its picks so Finish works.
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  if (screen.queryByRole('heading', { name: /Class Features/ })) {
    completeFeatures();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
  expect(screen.getByRole('region', { name: 'Class equipment' })).toBeInTheDocument();
}
/** The two optional rules sit in the closed "Equipment options" fold; open it like a player would. */
function openOptions() {
  const header = screen.getByRole('button', { name: 'Equipment options' });
  if (header.getAttribute('aria-expanded') !== 'true') fireEvent.click(header);
}
/** Equipment -> Details -> Review. */
function toReview() {
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
}

describe('CreationWizard starting equipment house rules', () => {
  const gold = () => screen.getByRole('button', { name: /^Gold remaining:/ });
  const rogueGold = classEquipmentOptions('rogue').find((o) => o.id === 'A')!.goldGp;
  const criminalGold = getBackground('criminal')!.equipment.packageGold;
  const toRogue = () => toEquipment('rogue', 'criminal', [['Dexterity', '2'], ['Constitution', '1']], 'dwarf');
  const count = (character: { inventory: { catalogId?: string; quantity: number }[] }, id: string) =>
    character.inventory.filter((i) => i.catalogId === id).reduce((n, i) => n + i.quantity, 0);

  it('merges the duplicate Robe by default and refunds its PHB cost (wizard + acolyte)', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toEquipment('wizard');
    // Wizard A 5 GP + Acolyte 8 GP + 1 GP refunded for the dropped second Robe.
    expect(gold()).toHaveTextContent('14 GP');
    expect(within(screen.getByTestId('equip-merged')).getByText(/Robe/)).toBeInTheDocument();
    expect(screen.getByRole('note', { name: 'Optional rules on' })).toHaveTextContent('Remove duplicate gear');
  });

  it('keeps both Robes when the merge rule is turned off', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toEquipment('wizard');
    openOptions();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove duplicate gear and refund it' }));
    expect(gold()).toHaveTextContent('13 GP');
    expect(screen.queryByTestId('equip-merged')).toBeNull();
  });

  it('refunds the duplicate Daggers and Thieves Tools into the built character (rogue + criminal)', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toRogue();
    // Refund: 2 Daggers at 2 GP + Thieves' Tools 25 GP = 29 GP.
    const total = rogueGold + criminalGold + 29;
    expect(gold()).toHaveTextContent(`${total} GP`);
    toReview();
    expect(screen.getByTestId('review-start-changes')).toHaveTextContent('Thieves');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const character = onComplete.mock.calls[0][0];
    expect(character.coins.gp).toBe(total);
    expect(count(character, 'dagger')).toBe(2);
    expect(count(character, 'thieves-tools')).toBe(1);
    expect(character.houseRules.mergeStartingDuplicates).toBe(true);
  });

  it('builds both copies when the rule is off', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toRogue();
    openOptions();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove duplicate gear and refund it' }));
    toReview();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const character = onComplete.mock.calls[0][0];
    expect(character.coins.gp).toBe(rogueGold + criminalGold);
    expect(count(character, 'dagger')).toBe(4);
    expect(count(character, 'thieves-tools')).toBe(2);
    expect(character.houseRules?.mergeStartingDuplicates).toBeUndefined();
  });

  it('keeps the two optional rules inside a closed Equipment options fold', () => {
    localStorage.clear();
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toEquipment('wizard');
    expect(screen.getByRole('button', { name: 'Equipment options' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('checkbox', { name: 'Remove duplicate gear and refund it' })).toBeNull();
    openOptions();
    expect(screen.getByRole('checkbox', { name: 'Remove duplicate gear and refund it' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sell back starting gear' })).not.toBeChecked();
  });
  it('shows no sell controls while sell back is off', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toEquipment('wizard');
    expect(screen.queryByRole('list', { name: 'Starting gear to sell back' })).toBeNull();
  });

  it('refuses to sell the unpriced Spellbook and says why (wizard)', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toEquipment('wizard');
    openOptions();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sell back starting gear' }));
    const list = screen.getByRole('list', { name: 'Starting gear to sell back' });
    expect(within(list).getByText(/prints no price for Spellbook/)).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: /^(Sell back|Undo selling) .*Spellbook/ })).toBeNull();
  });

  it('sells gear back, spends the gold, undoes a sale and builds the customized inventory', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toRogue();
    openOptions();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sell back starting gear' }));
    const base = rogueGold + criminalGold + 29;
    // Sell the Crowbar (2 GP) and one Dagger (2 GP), undo the Dagger, buy a Rope (1 GP).
    fireEvent.click(screen.getByRole('button', { name: 'Sell back one Crowbar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sell back one Dagger' }));
    expect(gold()).toHaveTextContent(`${base + 4} GP`);
    fireEvent.click(screen.getByRole('button', { name: 'Undo selling Dagger' }));
    expect(gold()).toHaveTextContent(`${base + 2} GP`);
    fireEvent.click(screen.getByRole('tab', { name: 'Gear' }));
    fireEvent.click(screen.getByRole('button', { name: 'Buy one Rope' }));
    expect(gold()).toHaveTextContent(`${base + 1} GP`);
    toReview();
    expect(screen.getByTestId('review-customized')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Sold back' })).toHaveTextContent('Crowbar');
    expect(screen.getByRole('list', { name: 'Bought' })).toHaveTextContent('Rope');
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const character = onComplete.mock.calls[0][0];
    expect(character.coins.gp).toBe(base + 1);
    expect(count(character, 'crowbar')).toBe(0);
    expect(count(character, 'dagger')).toBe(2);
    expect(count(character, 'rope')).toBeGreaterThanOrEqual(1);
    expect(character.houseRules.sellBackStartingEquipment).toBe(true);
  });

  it('works with the take-the-gold option (nothing to merge)', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toEquipment('wizard');
    fireEvent.click(screen.getByRole('tab', { name: '55 GP' }));
    expect(screen.queryByTestId('equip-merged')).toBeNull();
    expect(gold()).toHaveTextContent('63 GP');
  });
});