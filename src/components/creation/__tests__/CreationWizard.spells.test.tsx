import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import type { Character } from '../../../types/character';
import { knownSpellsByClass } from '../../../logic/known-spells';
import { next, toSkills, toAfterAbilities, pickAll, group, setCompleteFeaturePicks } from '../../../test-utils/wizard-driver';
afterEach(() => {
  cleanup();
  setCompleteFeaturePicks(false);
});
describe('CreationWizard Spells step', () => {
  it('a Wizard prepares only from the spellbook', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('wizard');
    toAfterAbilities(0);
    expect(screen.getByText(/Choose your spellbook spells first/)).toBeInTheDocument();
    const book = group(/Spellbook: choose/);
    const first = within(book).getAllByRole('checkbox')[0] as HTMLInputElement;
    fireEvent.click(first);
    const prepared = group(/Prepared spells: choose/);
    expect(within(prepared).getAllByRole('checkbox')).toHaveLength(1);
    // Removing it from the book also unprepares it.
    fireEvent.click(within(prepared).getAllByRole('checkbox')[0]);
    expect(screen.getByTestId('spells-prepared-counter')).toHaveTextContent('1 of 4');
    fireEvent.click(first);
    expect(screen.getByTestId('spells-prepared-counter')).toHaveTextContent('0 of 4');
  });

  it('shows school, casting time and tags per row and never blocks Next', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('cleric');
    toAfterAbilities(0);
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.getAllByText(/You can finish this later: the Overview will remind you/).length).toBeGreaterThan(0);
    const g = group(/cantrips: choose/);
    expect(within(g).getAllByText(/Action|Bonus Action|Reaction/).length).toBeGreaterThan(0);
    expect(within(g).getAllByRole('button', { name: /Details for/ }).length).toBeGreaterThan(0);
  });

  it('a Pact of the Tome Warlock must pick 3 cantrips and 2 rituals, stored as pactTome (PHB 2024 p.156)', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toSkills('warlock');
    toAfterAbilities(9);
    // Class Features step is stepped over by next(); go back to choose the pact there.
    fireEvent.click(screen.getByRole('button', { name: 'Back' })); // Equipment
    fireEvent.click(screen.getByRole('button', { name: 'Back' })); // Class Features
    expect(screen.getByRole('heading', { name: /Class Features/ })).toBeInTheDocument();
    const invocations = screen.getByTestId('features-warlock.invocations');
    fireEvent.click(within(invocations).getByRole('checkbox', { name: 'Pact of the Tome' }));
    expect(screen.getByText(/choose your three Book of Shadows cantrips/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // Equipment
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // Spells
    expect(screen.getByRole('heading', { name: /Step \d: Spells/ })).toBeInTheDocument();
    expect(screen.getByTestId('spells-tome-cantrips-counter')).toHaveTextContent('0 of 3 chosen');
    expect(screen.getByTestId('spells-tome-rituals-counter')).toHaveTextContent('0 of 2 chosen');
    expect(screen.getAllByText(/Required: you cannot finish until you choose these/).length).toBe(2);
    // Only Ritual-tagged level 1 spells are offered for the book's rituals.
    for (const box of within(group(/Book of Shadows rituals/)).getAllByRole('checkbox')) {
      expect(within(box.closest('li')!).getByText('Ritual')).toBeInTheDocument();
    }
    pickAll(group(/Warlock cantrips: choose/));
    pickAll(group(/Prepared spells: choose/));
    pickAll(within(group(/Book of Shadows cantrips/)).getByRole('list', { name: 'Spell choices' }), 3);
    pickAll(group(/Book of Shadows rituals/), 2);
    expect(screen.getByTestId('spells-tome-cantrips-counter')).toHaveTextContent('3 of 3 chosen');
    expect(screen.getByTestId('spells-tome-rituals-counter')).toHaveTextContent('2 of 2 chosen');
    next(); // Details
    next(); // Review
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const done = onComplete.mock.calls[0][0] as Character;
    expect(done.spellcasting?.pactTome?.cantrips).toHaveLength(3);
    expect(done.spellcasting?.pactTome?.rituals).toHaveLength(2);
    // Warlock spells include the book's, and the Warlock's own picks never count them.
    const warlock = knownSpellsByClass(done)[0];
    for (const id of done.spellcasting!.pactTome!.cantrips) expect(warlock.cantrips).toContain(id);
    for (const id of done.spellcasting!.pactTome!.rituals) expect(warlock.prepared).toContain(id);
    expect(done.spellcasting?.byClass?.warlock?.prepared).toHaveLength(2);
  });

  it('blocks Finish for a Pact of the Tome Warlock until the book is filled', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('warlock');
    toAfterAbilities(9);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(screen.getByTestId('features-warlock.invocations')).getByRole('checkbox', { name: 'Pact of the Tome' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    next(); // Details
    next(); // Review
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    expect(screen.getAllByText(/Book of Shadows/).length).toBeGreaterThan(0);
  });

  it('a Pact of the Chain Warlock has Find Familiar always prepared', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('warlock');
    toAfterAbilities(9);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(screen.getByTestId('features-warlock.invocations')).getByRole('checkbox', { name: 'Pact of the Chain' }));
    expect(screen.getByText(/Manage your familiar on the Companions page/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/Always prepared \(from class features, not counted\)/)).toHaveTextContent(/Find Familiar/);
  });
  it.each([
    ['bard', 'Dancing Lights', 'Charm Person'],
    ['cleric', 'Guidance', 'Bless'],
    ['druid', 'Druidcraft', 'Animal Friendship'],
    ['sorcerer', 'Light', 'Burning Hands'],
    ['warlock', 'Eldritch Blast', 'Hex'],
  ])('%s: Recommended tags mark the PHB suggestions in the cantrip and prepared pickers', (classId, cantrip, spell) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills(classId);
    toAfterAbilities(0);
    expect(screen.getByText(/The Player's Handbook recommends some spells for a new/)).toBeInTheDocument();
    const rowOf = (g: HTMLElement, name: string) => within(g).getByRole('checkbox', { name: new RegExp(`^${name}`) }).closest('li')!;
    expect(within(rowOf(group(/cantrips: choose/), cantrip)).getByText('Recommended')).toBeInTheDocument();
    expect(within(rowOf(group(/Prepared spells: choose/), spell)).getByText('Recommended')).toBeInTheDocument();
    // Only the book's picks are tagged: a few, not the whole list.
    const tagged = within(group(/Prepared spells: choose/)).getAllByText('Recommended');
    expect(tagged.length).toBeGreaterThan(0);
    expect(tagged.length).toBeLessThanOrEqual(4);
  });

  it.each([
    ['paladin', 'Heroism'],
    ['ranger', 'Ensnaring Strike'],
  ])('%s: Recommended tags mark the PHB suggestions in the prepared picker', (classId, spell) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills(classId);
    toAfterAbilities(0);
    const row = within(group(/Prepared spells: choose/)).getByRole('checkbox', { name: new RegExp(`^${spell}`) }).closest('li')!;
    expect(within(row).getByText('Recommended')).toBeInTheDocument();
    expect(within(group(/Prepared spells: choose/)).getAllByText('Recommended')).toHaveLength(2);
  });

  it('a Wizard sees the recommended cantrips and spellbook spells tagged', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('wizard');
    toAfterAbilities(0);
    expect(within(group(/cantrips: choose/)).getAllByText('Recommended')).toHaveLength(3);
    expect(within(group(/Spellbook: choose/)).getAllByText('Recommended')).toHaveLength(6);
  });

  it('goes Back from Spells to Equipment', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('wizard');
    toAfterAbilities(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: /Equipment(?! options)/ })).toBeInTheDocument();
  });
});
