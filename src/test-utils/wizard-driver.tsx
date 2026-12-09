import { expect } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { ABILITIES } from '../types/character';
import { chooseBackground, chooseSpecies, completeFeatures } from '../components/creation/__tests__/wizard-test-helpers';

/**
 * Shared Creation Wizard driver: the step-walking helpers that the wizard test files used to
 * copy (next, goTo, toSkills, toAfterAbilities, pickAll). Pickers use plain DOM queries inside a
 * group, which is much cheaper than role queries over the whole wizard DOM.
 */

const NAMES: Record<string, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

/** What next() does on the Class Features step: `skip` steps over it, `complete` makes its picks first. */
let featuresMode: 'skip' | 'complete' = 'skip';
/** Set by a test that finishes the wizard (Finish is blocked until the Class Features picks are made). Reset it in afterEach. */
export function setCompleteFeaturePicks(on: boolean): void {
  featuresMode = on ? 'complete' : 'skip';
}

export const nextButton = (): HTMLElement => screen.getByRole('button', { name: /^(Next|Finish)$/ });
/** One press of Next (or Finish), with no step-over logic. */
export const pressNext = (): void => {
  fireEvent.click(nextButton());
};

/** Next, then step over the Class Features step (making its picks when setCompleteFeaturePicks(true)). */
export function next(): void {
  pressNext();
  if (screen.queryByRole('heading', { name: /Class Features/ })) {
    if (featuresMode === 'complete') completeFeatures();
    pressNext();
  }
}

/** Press `advance` (default: next) until the heading appears; fails (never hangs) after 10 presses. */
export function goTo(heading: RegExp, advance: () => void = next): void {
  for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: heading }); i++) advance();
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
}

/** Assign the standard array on the Ability Scores step. */
export function assignStandardScores(): void {
  ABILITIES.forEach((ability, i) => {
    fireEvent.change(screen.getByLabelText(`${NAMES[ability]} score assignment`), { target: { value: String(i) } });
  });
}

/** Name + class, then Origin (acolyte + the given species), landing on the Skills step. */
export function toSkills(classId: string, species = 'human', name = 'Tester'): void {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: name } });
  next();
  chooseBackground('acolyte');
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
  next(); // Background -> Species
  chooseSpecies(species);
  next();
}

/** Enabled, unchecked checkboxes inside a container (one DOM query, no accessibility-tree walk). */
function openBoxes(container: HTMLElement): HTMLInputElement[] {
  return [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]:not(:checked):not(:disabled)')];
}

/** Clicks up to limit enabled, unchecked checkboxes in the group (the cap stops it sooner). */
export function pickAll(group: HTMLElement, limit = Infinity): void {
  let clicked = 0;
  for (const box of openBoxes(group)) {
    if (clicked >= limit) break;
    // A click can disable the rest at a cap, so re-check before each one.
    if (box.disabled || box.checked) continue;
    fireEvent.click(box);
    clicked++;
  }
  expect(clicked).toBeGreaterThan(0);
}

/** From Skills: pick `skills` class skills (0 = none), then assign the standard array and walk to Spells or Details. */
export function toAfterAbilities(skills: number): void {
  if (skills > 0) pickAll(screen.getByRole('group', { name: /Choose \d+ class skill/ }), skills);
  next();
  assignStandardScores();
  next(); // Ability Scores -> Equipment (the default package is enough)
  // The Acolyte background's Holy Symbol is a package pick (FEAT-006); take the first one.
  for (const holySymbol of screen.queryAllByLabelText('Choose Holy Symbol')) {
    fireEvent.change(holySymbol, { target: { value: 'Holy Symbol (Amulet)' } });
  }
  next(); // Equipment -> (Class Features, stepped over) -> Spells or Details
}

export const group = (name: RegExp): HTMLElement => screen.getByRole('group', { name });
export const checkedCount = (g: HTMLElement): number =>
  [...g.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].filter((b) => b.checked && !b.disabled).length;
