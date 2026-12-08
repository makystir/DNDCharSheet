import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCharacter } from '../../storage/character-store';
import type { Character } from '../../types/character';
import type { ClassId } from '../../data/classes';
import { characterCompleteness } from '../completeness';
import { CLASS_KEYS } from './completeness-expected';

/**
 * Every fix anchor the completeness model emits must exist as an element id
 * `fix-<anchor>` on its page. The mapping below names the component that carries
 * each anchor; the test reads that source file for the matching marker.
 * Anchors with no row here (level-up, hp)
 * are not emitted: they navigate to the page only.
 */
const TARGETS: { match: RegExp; file: string; marker: (anchor: string) => string }[] = [
  { match: /^class-skills$/, file: 'pages/CharacterPage.tsx', marker: () => 'id="fix-class-skills"' },
  { match: /^weapon-mastery$/, file: 'pages/CharacterPage.tsx', marker: () => 'id="fix-weapon-mastery"' },
  { match: /^subclass-.+$/, file: 'pages/CharacterPage.tsx', marker: () => 'fix-subclass-${' },
  { match: /^personal-details$/, file: 'pages/character/PersonalDetailsSection.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^(languages|versatile|background-tool|background-feat)$/, file: 'pages/character/OriginChoicesCard.tsx', marker: (a) => `id="fix-${a}"` },
  { match: /^choices-pending$/, file: 'pages/AdvancementPage.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^class-choices$/, file: 'pages/AdvancementPage.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^feat-slots$/, file: 'pages/advancement/FeatSlotsSection.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^fighting-style$/, file: 'pages/advancement/FightingStyleSection.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^expertise$/, file: 'pages/advancement/ExpertisePending.tsx', marker: (a) => `id="fix-${a}"` },
  { match: /^feature-languages$/, file: 'pages/advancement/LanguagePicksPending.tsx', marker: (a) => `id="fix-${a}"` },
  { match: /^spell-picks-.+-(cantrips|prepared|spellbook)$/, file: 'pages/SpellsPage.tsx', marker: (a) => `-${a.split('-').pop()}\`}` },
  { match: /^illegal-spells$/, file: 'pages/SpellsPage.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^mystic-arcanum$/, file: 'pages/spells/MysticArcanumCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^feat-spell-picks$/, file: 'pages/spells/FeatSpellPicksCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^elemental-adept-type$/, file: 'combat/ElementalAdeptCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^class-flavor$/, file: 'pages/character/ClassFlavorCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^chosen-resistances$/, file: 'combat/ChosenResistancesCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^weapon-master-kind$/, file: 'combat/WeaponMasterKindCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^savant-spells$/, file: 'pages/spells/SavantSpellsCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^magical-discoveries$/, file: 'pages/spells/MagicalDiscoveriesCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^pact-of-the-tome$/, file: 'pages/spells/PactTomeCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^primal-companion$/, file: 'companions/CreaturesTab.tsx', marker: (a) => `anchor="${a}"` },
];

const read = (file: string): string => readFileSync(join(process.cwd(), 'src', 'components', file), 'utf8');

const bare = (classId: string, level: number): Character => ({
  ...createCharacter('Bare'),
  level,
  classes: [{ id: classId as ClassId, level }],
});

describe('completeness fix anchors', () => {
  it('every emitted anchor has a target component carrying its id', () => {
    const anchors = new Set<string>();
    for (const classId of CLASS_KEYS) {
      for (const level of [1, 3, 5, 11, 20]) {
        for (const item of characterCompleteness(bare(classId, level))) {
          if (item.fix.anchor) anchors.add(item.fix.anchor);
        }
      }
    }
    const withRanger = {
      ...bare('ranger', 3),
      species: { id: 'human' },
      backgroundSelection: { id: 'artisan', abilities: [], equipmentChoice: 'B' },
    } as unknown as Character;
    for (const item of characterCompleteness(withRanger)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const arcanum = { ...bare('warlock', 11), spellcasting: { mysticArcana: {} } } as unknown as Character;
    for (const item of characterCompleteness(arcanum)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const tome = { ...bare('warlock', 5), classChoices: { 'warlock.invocations': ['pact-of-the-tome'] } } as unknown as Character;
    for (const item of characterCompleteness(tome)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const featSpells = {
      ...bare('fighter', 4),
      advancement: { feats: [{ featId: 'fey-touched', level: 4, abilityIncreases: { cha: 1 } }] },
    } as unknown as Character;
    for (const item of characterCompleteness(featSpells)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const weaponMaster = { ...bare('wizard', 4), advancement: { feats: [{ featId: 'weapon-master', level: 4 }] } } as unknown as Character;
    for (const item of characterCompleteness(weaponMaster)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('pact-of-the-tome');
    expect(anchors).toContain('feat-spell-picks');
    expect(anchors).toContain('weapon-master-kind');
    const adept = { ...bare('wizard', 4), advancement: { feats: [{ featId: 'elemental-adept', level: 4, abilityIncreases: { int: 1 } }] } } as unknown as Character;
    for (const item of characterCompleteness(adept)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('elemental-adept-type');
    const boon = { ...bare('wizard', 19), advancement: { feats: [{ featId: 'boon-of-energy-resistance', level: 19, abilityIncreases: { int: 1 } }] } } as unknown as Character;
    for (const item of characterCompleteness(boon)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('chosen-resistances');
    const savant = { ...bare('wizard', 3), classes: [{ id: 'wizard', level: 3, subclassId: 'evoker' }] } as unknown as Character;
    for (const item of characterCompleteness(savant)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const lore = { ...bare('bard', 6), classes: [{ id: 'bard', level: 6, subclassId: 'lore' }] } as unknown as Character;
    for (const item of characterCompleteness(lore)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    const feyWanderer = { ...bare('ranger', 3), classes: [{ id: 'ranger', level: 3, subclassId: 'feyWanderer' }] } as unknown as Character;
    for (const item of characterCompleteness(feyWanderer)) if (item.fix.anchor) anchors.add(item.fix.anchor);
    expect(anchors).toContain('class-flavor');
    expect(anchors).toContain('savant-spells');
    expect(anchors).toContain('magical-discoveries');
    expect(anchors.size).toBeGreaterThan(5);
    for (const anchor of anchors) {
      const target = TARGETS.find((t) => t.match.test(anchor));
      expect(target, `no target mapped for anchor ${anchor}`).toBeDefined();
      expect(read(target!.file), `${anchor} in ${target!.file}`).toContain(target!.marker(anchor));
    }
  });
});