// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, cleanup, renderHook } from '@testing-library/react';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import type { ClassId } from '../../data/classes';
import { applyBackground } from '../backgrounds';
import { characterCompleteness } from '../completeness';
import type { CompletenessItem } from '../completeness';
import { useScrollToAnchor } from '../../hooks/useScrollToAnchor';
import { CharacterPage } from '../../components/pages/CharacterPage';
import { AdvancementPage } from '../../components/pages/AdvancementPage';
import { SpellsPage } from '../../components/pages/SpellsPage';
import { InventoryPage } from '../../components/pages/InventoryPage';
import { CompanionsPage } from '../../components/pages/CompanionsPage';
/**
 * The Assistant jump for EVERY anchor the completeness model emits: the page the item names is mounted on the item's
 * sub-tab with every fold closed, the jump runs (useScrollToAnchor, as App does), and the target `fix-<anchor>` must
 * exist, sit in no closed fold or hidden subtree, and hold focus (itself or a control inside it).
 */
afterEach(() => {
  cleanup();
  localStorage.clear();
});
const bare = (classId: string, level: number, over: Partial<Character> = {}): Character =>
  ({ ...createCharacter('Bare'), level, classes: [{ id: classId as ClassId, level }], ...over }) as Character;
const allocation = [{ ability: 'int' as const, amount: 2 }, { ability: 'con' as const, amount: 1 }];
const wizardSage = applyBackground(
  { ...createCharacter('Pip'), level: 1, classes: [{ id: 'wizard', level: 1, skillChoices: ['arcana', 'investigation'] }], species: { id: 'dwarf' } } as unknown as Character,
  'sage' as never,
  { abilityAllocation: allocation, equipmentChoice: 'A' },
  1,
);
const FIXTURES: Character[] = [
  wizardSage,
  ...['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'].flatMap((c) =>
    [1, 3, 5, 11].map((l) => bare(c, l)),
  ),
  { ...bare('ranger', 3), species: { id: 'human' }, backgroundSelection: { id: 'artisan', abilities: [], equipmentChoice: 'B' } } as unknown as Character,
  { ...bare('warlock', 11), spellcasting: { mysticArcana: {} } } as unknown as Character,
  { ...bare('warlock', 5), classChoices: { 'warlock.invocations': ['pact-of-the-tome'] } } as unknown as Character,
  { ...bare('fighter', 4), advancement: { feats: [{ featId: 'fey-touched', level: 4, abilityIncreases: { cha: 1 } }] } } as unknown as Character,
  { ...bare('wizard', 4), advancement: { feats: [{ featId: 'weapon-master', level: 4 }] } } as unknown as Character,
  { ...bare('wizard', 4), advancement: { feats: [{ featId: 'elemental-adept', level: 4, abilityIncreases: { int: 1 } }] } } as unknown as Character,
  { ...bare('wizard', 19), advancement: { feats: [{ featId: 'boon-of-energy-resistance', level: 19, abilityIncreases: { int: 1 } }] } } as unknown as Character,
  { ...bare('wizard', 3), classes: [{ id: 'wizard', level: 3, subclassId: 'evoker' }] } as unknown as Character,
  { ...bare('bard', 6), classes: [{ id: 'bard', level: 6, subclassId: 'lore' }] } as unknown as Character,
  { ...bare('ranger', 3), classes: [{ id: 'ranger', level: 3, subclassId: 'feyWanderer' }] } as unknown as Character,
  { ...bare('fighter', 1), inventory: [1, 2, 3, 4].map((n) => ({ id: `r${n}`, kind: 'equipment', name: `Ring ${n}`, quantity: 1, attuned: true })) } as unknown as Character,
  { ...bare('paladin', 2), fightingStyleAlternatives: { paladin: { kind: 'blessed-warrior', cantrips: [] } } } as unknown as Character,
  // Multiclass picks (Choices Pending on Level Up), Ranger languages, Rogue Expertise, an illegal spell, Beast Master.
  { ...bare('fighter', 2), classes: [{ id: 'fighter', level: 1 }, { id: 'bard', level: 1 }] } as unknown as Character,
  { ...bare('fighter', 2), classes: [{ id: 'fighter', level: 1 }, { id: 'rogue', level: 1 }] } as unknown as Character,
  bare('ranger', 2),
  bare('rogue', 1),
  { ...createCharacter('Skipped'), level: 1, classes: [] } as unknown as Character,
  { ...bare('wizard', 1), spellcasting: { byClass: { wizard: { prepared: ['cure-wounds'] } } } } as unknown as Character,
  { ...bare('ranger', 3), classes: [{ id: 'ranger', level: 3, subclassId: 'beastMaster' }] } as unknown as Character,
  { ...bare('ranger', 3), classes: [{ id: 'ranger', level: 3, subclassId: 'beast-master' }] } as unknown as Character,
];
/** One character per distinct anchor, with the item that emits it. */
function anchorCases(): Array<{ anchor: string; item: CompletenessItem; character: Character }> {
  const seen = new Map<string, { anchor: string; item: CompletenessItem; character: Character }>();
  for (const character of FIXTURES) {
    for (const item of characterCompleteness(character)) {
      const anchor = item.fix.anchor;
      if (anchor && !seen.has(anchor)) seen.set(anchor, { anchor, item, character });
    }
  }
  return [...seen.values()];
}
/** The page with live state, as App holds it: a fold whose open state lives on the character (Personal Details) opens. */
function Page({ item, initial }: { item: CompletenessItem; initial: Character }) {
  const [character, onChange] = useState(initial);
  const subTab = item.fix.subTab ?? null;
  switch (item.fix.page) {
    case 'character':
      return <CharacterPage character={character} onChange={onChange} subTab={subTab} />;
    case 'advancement':
      return <AdvancementPage character={character} onChange={onChange} />;
    case 'spells':
      return <SpellsPage character={character} onChange={onChange} subTab={subTab} />;
    case 'inventory':
      return <InventoryPage character={character} onChange={onChange} />;
    case 'companions':
      return <CompanionsPage character={character} onChange={onChange} subTab={subTab} />;
    default:
      throw new Error(`no page mapping for ${item.fix.page}`);
  }
}
const mountPage = (item: CompletenessItem, character: Character) => render(<Page item={item} initial={character} />);
/** Closes every open fold header on the page, so the jump has to open the target's folds itself. */
function closeEveryFold(): void {
  for (let pass = 0; pass < 3; pass += 1) {
    const open = Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-expanded="true"]')).filter(
      (b) => b.nextElementSibling?.hasAttribute('data-expanded') || b.hasAttribute('aria-controls'),
    );
    if (open.length === 0) return;
    act(() => open.forEach((b) => b.click()));
  }
}
const hiddenBy = (el: HTMLElement): string | undefined => {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    if (n.getAttribute('data-expanded') === 'false') return 'closed fold';
    if (n.hidden) return 'hidden';
    if (n.getAttribute('aria-hidden') === 'true') return 'aria-hidden';
  }
  return undefined;
};
describe('every completeness anchor survives the Assistant jump', () => {
  const cases = anchorCases();
  it('the fixtures emit the anchors of the Character page, Level Up and Spells', () => {
    const anchors = cases.map((c) => c.anchor);
    for (const a of ['class-skills', 'feat-slots', 'choices-pending', 'weapon-mastery', 'background-feat', 'foundation-species']) expect(anchors).toContain(a);
  });
  it('the fixtures emit every literal anchor in completeness.ts', () => {
    const src = readFileSync(join(process.cwd(), 'src', 'logic', 'completeness.ts'), 'utf8');
    const literal = new Set([...src.matchAll(/anchor: '([a-z-]+)'/g)].map((m) => m[1]!));
    const emitted = new Set(cases.map((c) => c.anchor));
    expect([...literal].filter((a) => !emitted.has(a))).toEqual([]);
  });  it.each(cases.map((c) => [c.anchor, c] as const))('%s', async (_anchor, { anchor, item, character }) => {
    Element.prototype.scrollIntoView = vi.fn();
    mountPage(item, character);
    closeEveryFold();
    renderHook(() => useScrollToAnchor(anchor, 1, item.fix.page, item.fix.subTab ?? null));
    await vi.waitFor(
      () => {
        const el = document.getElementById(`fix-${anchor}`);
        expect(el, `fix-${anchor} on ${item.fix.page}/${item.fix.subTab ?? ''}`).not.toBeNull();
        expect(hiddenBy(el!), `fix-${anchor} hidden`).toBeUndefined();
        expect(el!.contains(document.activeElement), `fix-${anchor} focus`).toBe(true);
      },
      { timeout: 3000 },
    );
  });
});
