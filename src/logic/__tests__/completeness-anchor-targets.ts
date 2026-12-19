import { readFileSync } from 'node:fs';
import { join } from 'node:path';
/**
 * Every fix anchor the completeness model emits must exist as an element id
 * `fix-<anchor>` on its page. Each row names the component that carries an anchor and
 * the marker string that component must contain. Shared by completeness-anchors.test.ts
 * and completeness-registry.test.ts so a new anchor is mapped in one place.
 */
export const TARGETS: { match: RegExp; file: string; marker: (anchor: string) => string }[] = [
  { match: /^class-skills$/, file: 'pages/CharacterPage.tsx', marker: () => 'id="fix-class-skills"' },
  { match: /^weapon-mastery$/, file: 'pages/CharacterPage.tsx', marker: () => 'id="fix-weapon-mastery"' },
  { match: /^subclass-.+$/, file: 'pages/CharacterPage.tsx', marker: () => 'fix-subclass-${' },
  { match: /^foundation-class$/, file: 'pages/CharacterPage.tsx', marker: (a) => `id="fix-${a}"` },
  { match: /^foundation-species$/, file: 'pages/character/PersonalDetailsSection.tsx', marker: (a) => `anchorId="fix-${a}"` },
  { match: /^personal-details$/, file: 'pages/character/PersonalDetailsSection.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^(languages|versatile|background-tool|background-feat|background-abilities|foundation-background)$/, file: 'pages/character/OriginChoicesCard.tsx', marker: (a) => `id="fix-${a}"` },
  { match: /^choices-pending$/, file: 'pages/AdvancementPage.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^class-choices$/, file: 'pages/AdvancementPage.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^feat-slots$/, file: 'pages/advancement/FeatSlotsSection.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^fighting-style-cantrips-.+$/, file: 'pages/advancement/FightingStyleSection.tsx', marker: () => 'id={`fix-fighting-style-cantrips-${slot.key}`}' },
  { match: /^attunement$/, file: 'pages/AttunementCard.tsx', marker: (a) => `anchor="${a}"` },
  { match: /^armor$/, file: 'pages/InventoryPage.tsx', marker: (a) => `anchor="${a}"` },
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

/** Why an anchor has no element, or undefined when its target component carries the marker. */
export function anchorProblem(anchor: string): string | undefined {
  const target = TARGETS.find((t) => t.match.test(anchor));
  if (!target) return `no target mapped for anchor ${anchor}`;
  return read(target.file).includes(target.marker(anchor)) ? undefined : `${anchor} is missing from ${target.file}`;
}
