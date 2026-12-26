import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import { CombatPage } from '../../pages/CombatPage';
import { CharacterPage } from '../../pages/CharacterPage';
import { ABILITIES } from '../../../types/character';
import type { Character } from '../../../types/character';
import { characterArmorClassBreakdown } from '../../../logic/armor-class';
import { chooseSpecies, completeFeatures, pickClassSkills, chooseBackground } from './wizard-test-helpers';

// Verification of the wizard auto-equip through the real wizard UI: purchases, package, both, the quick
// build, the Review step, and the Combat and Character pages that read the result.
afterEach(cleanup);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

/** Step by step to the Equipment step (Acolyte + Human), as CreationWizard.equipment.test does. */
function toEquipment(classId: string) {
  fireEvent.change(screen.getByLabelText('Class'), { target: { value: classId } });
  fireEvent.change(screen.getByLabelText('Character Name'), { target: { value: 'Tester' } });
  press('Next');
  chooseBackground('acolyte');
  fireEvent.change(screen.getByLabelText('Intelligence background increase'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Wisdom background increase'), { target: { value: '1' } });
  press('Next');
  chooseSpecies('human');
  press('Next');
  pickClassSkills();
  press('Next');
  const names: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
  ABILITIES.forEach((a, i) => {
    fireEvent.change(screen.getByLabelText(`${names[a]} score assignment`), { target: { value: String(i) } });
  });
  press('Next');
  if (screen.queryByRole('heading', { name: /Class Features/ })) {
    completeFeatures();
    press('Next');
  }
  expect(screen.getByRole('region', { name: 'Class equipment' })).toBeInTheDocument();
}
const toReview = () => {
  // Equipment -> Details -> (Spells for casters) -> Review.
  for (let i = 0; i < 4 && !screen.queryByRole('button', { name: 'Finish' }); i++) press('Next');
};

const cat = (c: Character, id?: string) => c.inventory?.find((i) => i.id === id)?.catalogId;
const equippedCatalog = (c: Character) => ({
  armor: cat(c, c.equipped?.armorItemId),
  shield: cat(c, c.equipped?.shieldItemId),
  weapons: (c.equipped?.weaponItemIds ?? []).map((id) => cat(c, id)),
});
function run(classId: string, shop: (() => void) | undefined, goldTab?: string): Character {
  const onComplete = vi.fn();
  render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
  toEquipment(classId);
  if (goldTab) tab(goldTab);
  shop?.();
  toReview();
  press('Finish');
  return onComplete.mock.calls[0][0] as Character;
}
const buy = (name: string) => press(`Buy one ${name}`);

describe('wizard auto-equip through the UI', () => {
  it('Fighter buys chain mail, a shield and a longsword (gold option): all equipped, AC 18', () => {
    const c = run('fighter', () => {
      buy('Longsword');
      tab('Armor');
      buy('Chain Mail');
      buy('Shield');
    }, '155 GP');
    expect(equippedCatalog(c)).toEqual({ armor: 'chain-mail', shield: 'shield', weapons: ['longsword'] });
    // Chain Mail 16 + Shield 2 (Acolyte human, Dex 12 not used by Chain Mail).
    expect(characterArmorClassBreakdown(c).total).toBe(18);
  });

  it('Wizard buys a dagger only: dagger equipped, no armor, AC unarmored', () => {
    const c = run('wizard', () => buy('Dagger'), '55 GP');
    expect(equippedCatalog(c)).toEqual({ armor: undefined, shield: undefined, weapons: ['dagger'] });
  });

  it('Wizard buys armor and a shield it is not trained for: they are NOT worn', () => {
    const c = run('wizard', () => {
      tab('Armor');
      buy('Studded Leather Armor');
      buy('Shield');
    }, '55 GP');
    expect(c.equipped?.armorItemId).toBeUndefined();
    expect(c.equipped?.shieldItemId).toBeUndefined();
    expect(c.inventory?.some((i) => i.catalogId === 'studded-leather-armor')).toBe(true);
  });

  it('Fighter buys two suits and two shields: the best suit and one shield are worn', () => {
    const c = run('fighter', () => {
      tab('Armor');
      buy('Studded Leather Armor');
      buy('Chain Mail');
      buy('Shield');
      buy('Shield');
    }, '155 GP');
    expect(equippedCatalog(c)).toMatchObject({ armor: 'chain-mail', shield: 'shield' });
    const shield = c.inventory?.find((i) => i.catalogId === 'shield');
    expect(shield?.quantity).toBe(2);
    expect(characterArmorClassBreakdown(c).total).toBe(18);
  });

  it('package plus purchases: the package armor stays and nothing changes without a purchase', () => {
    // Fighter package A: Chain Mail + Greatsword (two hands).
    const c = run('fighter', () => {}, undefined);
    expect(equippedCatalog(c)).toMatchObject({ armor: 'chain-mail', weapons: ['greatsword'] });
  });
  it('package A plus a bought Shield: the starting Greatsword wins, the Shield stays in the pack', () => {
    // Fighter package A: Chain Mail + Greatsword (two hands). A bought Shield never displaces it.
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toEquipment('fighter');
    tab('Armor');
    buy('Shield');
    toReview();
    const review = document.body.textContent ?? '';
    expect(review).toMatch(/Chain Mail.*\(worn\)/);
    expect(review).toMatch(/Greatsword.*\(equipped\)/);
    expect(review).not.toMatch(/Shield[^A-Za-z]{0,6}\(worn\)/);
    press('Finish');
    const c = onComplete.mock.calls[0][0] as Character;
    expect(equippedCatalog(c)).toEqual({ armor: 'chain-mail', shield: undefined, weapons: ['greatsword'] });
    expect(c.inventory?.some((i) => i.catalogId === 'shield')).toBe(true);
    expect(characterArmorClassBreakdown(c).total).toBe(16);
  });

  it('Review marks what starts equipped, and the Combat and Character pages show it', () => {
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
    toEquipment('fighter');
    tab('155 GP');
    buy('Longsword');
    tab('Armor');
    buy('Chain Mail');
    buy('Shield');
    toReview();
    const review = document.body.textContent ?? '';
    expect(review).toMatch(/Longsword.*\(equipped\)/);
    expect(review).toMatch(/Chain Mail.*\(worn\)/);
    expect(review).toMatch(/Shield.*\(worn\)/);
    press('Finish');
    const c = onComplete.mock.calls[0][0] as Character;
    cleanup();

    render(<CombatPage character={c} onChange={vi.fn()} />);
    const attacks = screen.getByLabelText('Equipped weapons');
    expect(within(attacks).getByText(/Longsword/)).toBeInTheDocument();
    const ac = screen.getAllByRole('button', { name: /^Armor Class/ })[0];
    expect(ac.getAttribute('aria-label')).toBe('Armor Class: 18');
    const description = ac.getAttribute('aria-description') ?? '';
    expect(description).toMatch(/Chain Mail/i);
    expect(description).toMatch(/Shield/i);
    cleanup();

    render(<CharacterPage character={c} onChange={vi.fn()} subTab="overview" />);
    const overviewAc = screen.getAllByRole('button', { name: /^Armor Class/ })[0];
    expect(overviewAc.getAttribute('aria-label')).toBe('Armor Class: 18');
    expect(overviewAc.getAttribute('aria-description') ?? '').toMatch(/Chain Mail/i);
  });

  it('Quick build and step by step hand over the same equipped gear for the same class and background', () => {
    const stepped = run('fighter', undefined, undefined);
    cleanup();
    const onComplete = vi.fn();
    render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} initialMode="quick" />);
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'fighter' } });
    press('Next');
    chooseBackground('acolyte');
    press('Next');
    chooseSpecies('human');
    fireEvent.change(screen.getByLabelText('Character name'), { target: { value: 'Quick' } });
    press('Apply suggestions and review');
    if (/class skill/i.test(screen.queryByTestId('review-open')?.textContent ?? '')) {
      press('Change skills');
      pickClassSkills();
      press('Back to Review');
    }
    press('Finish');
    const quick = onComplete.mock.calls[0][0] as Character;
    expect(equippedCatalog(quick)).toEqual(equippedCatalog(stepped));
  });
});