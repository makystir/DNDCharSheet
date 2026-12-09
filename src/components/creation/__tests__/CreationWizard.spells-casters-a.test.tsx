import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import type { Character } from '../../../types/character';
import type { ClassId } from '../../../data/classes';
import { STARTING_CHOICES } from '../../../logic/__tests__/starting-choices-golden';
import { next, toSkills, toAfterAbilities, pickAll, group, checkedCount, setCompleteFeaturePicks } from '../../../test-utils/wizard-driver';
afterEach(() => {
  cleanup();
  setCompleteFeaturePicks(false);
});
const CASTERS = STARTING_CHOICES.filter((r) => r.spells !== null);
const HALF = Math.ceil(CASTERS.length / 2);
const NON_CASTERS = STARTING_CHOICES.filter((r) => r.spells === null);
describe('CreationWizard Spells step (non-casters and first casters)', () => {
  it.each(NON_CASTERS.map((r) => [r.classId] as const))('%s never sees a Spells step', (classId) => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).not.toMatch(/Spells/);
    toSkills(classId);
    toAfterAbilities(0);
    expect(screen.getByRole('heading', { name: /Alignment & Details/ })).toBeInTheDocument();
  });

  it.each(CASTERS.slice(0, HALF).map((r) => [r.classId, r] as const))('%s: step appears, caps hold, picks land in byClass', (classId, row) => {
    const onComplete = vi.fn();
    setCompleteFeaturePicks(true);
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
    expect(screen.getByRole('group', { name: 'Step progress' }).textContent).toMatch(
      /Ability Scores.*Spells.*Details/,
    );
    toSkills(classId);
    toAfterAbilities(9); // every class skill the class allows (the cap stops it)
    // Step 7, or 8 when the class has a Class Features step before it.
    expect(screen.getByRole('heading', { name: /Step [78]: Spells/ })).toBeInTheDocument();
    expect(screen.getByText(/Casters prepare a list of spells\./)).toBeInTheDocument();
    expect(screen.getByText(/You can change your prepared spells after a Long Rest/)).toBeInTheDocument();
    expect(screen.queryByText(/memoriz/i)).toBeNull();
    const spells = row.spells!;

    if (spells.cantrips > 0) {
      expect(screen.getByTestId('spells-cantrips-counter')).toHaveTextContent(`0 of ${spells.cantrips} chosen`);
      const g = group(/cantrips: choose/);
      pickAll(g);
      expect(checkedCount(g)).toBe(spells.cantrips);
      expect(screen.getByTestId('spells-cantrips-counter')).toHaveTextContent(
        `${spells.cantrips} of ${spells.cantrips} chosen`,
      );
      // At the cap every unchecked pick is disabled.
      const unchecked = (within(g).getAllByRole('checkbox') as HTMLInputElement[]).filter((b) => !b.checked);
      expect(unchecked.length).toBeGreaterThan(0);
      expect(unchecked.every((b) => b.disabled)).toBe(true);
    } else {
      expect(screen.queryByRole('group', { name: /cantrips: choose/ })).toBeNull();
    }

    if (spells.spellbook !== null) {
      expect(screen.getByTestId('spells-spellbook-counter')).toHaveTextContent(`0 of ${spells.spellbook} chosen`);
      pickAll(group(/Spellbook: choose/));
      expect(screen.getByTestId('spells-spellbook-counter')).toHaveTextContent(
        `${spells.spellbook} of ${spells.spellbook} chosen`,
      );
    }
    pickAll(group(/Prepared spells: choose/));
    expect(screen.getByTestId('spells-prepared-counter')).toHaveTextContent(
      `${spells.prepared} of ${spells.prepared} chosen`,
    );

    next(); // Details
    next(); // Review
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const stored = (onComplete.mock.calls[0][0] as Character).spellcasting?.byClass?.[classId as ClassId];
    expect(stored?.cantrips?.length ?? 0).toBe(spells.cantrips);
    expect(stored?.prepared).toHaveLength(spells.prepared);
    if (spells.spellbook !== null) {
      expect(stored?.spellbook).toHaveLength(spells.spellbook);
      expect(stored?.prepared?.every((id) => stored.spellbook?.includes(id))).toBe(true);
    }
    expect(Object.keys((onComplete.mock.calls[0][0] as Character).spellcasting ?? {})).toEqual(['byClass']);
  });

});
