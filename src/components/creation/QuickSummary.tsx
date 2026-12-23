import type { Character, SpellcastingState } from '../../types/character';
import { ABILITIES, ABILITY_ABBR, SKILLS } from '../../types/character';
import { getClass } from '../../data/classes';
import { getSpecies } from '../../data/species';
import { getBackground } from '../../data/backgrounds';
import { getFeat } from '../../data/feats';
import { getWeapon } from '../../data/weapons';
import { primaryClass } from '../../logic/classes';
import { effectiveAbilityScores } from '../../logic/feats';
import { effectiveSkillTraining } from '../../logic/skills';
import { knownLanguages } from '../../logic/languages';
import { formatCopper, purseToCopper } from '../../logic/starting-equipment';
import { CREATION_CHOICE_KEYS, choiceStatus, parseInvocationEntry } from '../../logic/class-choices';
import { choiceOptionViews } from '../../logic/class-choice-options';
import { classSkillPickState, startingChoicesFor } from '../../logic/starting-choices';
import { hasCreationFeatures } from '../../logic/creation-features';
import { formatLanguage } from '../pages/sheet-helpers';
import type { ReviewEditTarget } from '../../logic/creation-open-items';
import styles from './CreationWizard.module.css';

export interface QuickSummaryProps {
  /** The character as it would be created if the player pressed Finish now. */
  character: Character;
  /** Display names of the starting gear, in order. */
  itemNames: string[];
  /** Open the step that owns a line. */
  onEdit?: (target: ReviewEditTarget) => void;
}

interface Line {
  id: string;
  label: string;
  text: string;
  target: ReviewEditTarget | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The six plain lines Quick build shows at the top of Review (simplicity pass 2, item 31). They state choices
 * only. Totals such as Hit Points and Armor Class are in "At a glance" right below, with their breakdowns.
 */
export function QuickSummary({ character, itemNames, onEdit }: QuickSummaryProps) {
  const cls = getClass(primaryClass(character)?.id);
  const species = getSpecies(character.species?.id);
  const background = getBackground(character.backgroundSelection?.id);
  const scores = effectiveAbilityScores(character);

  // 1. Who.
  const languages = knownLanguages(character).map(formatLanguage).join(', ');
  const who = `${[species?.name, cls?.name].filter(Boolean).join(' ')}${background ? `, ${background.name} background` : ''}. Languages: ${languages}.`;

  // 2. Ability scores.
  const abilityText = ABILITIES.map((a) => `${ABILITY_ABBR[a]} ${scores[a]}`).join(', ');

  // 3. Skills.
  const skillNames = SKILLS.filter((s) => effectiveSkillTraining(character, s.id).proficient).map((s) => s.name);
  const pickState = classSkillPickState(character);
  const short = pickState !== undefined && pickState.have < pickState.need;
  const skillText = `${skillNames.length > 0 ? skillNames.join(', ') : 'None yet'}${
    short ? ` (${pickState.have} of ${pickState.need} class skills chosen)` : ''
  }`;

  // 4. Class choices (the Class Features step).
  const featureParts: string[] = [];
  const styleFeat = (character.advancement?.feats ?? []).find((f) => f.grantedBy !== undefined);
  if (styleFeat) featureParts.push(`Fighting Style: ${getFeat(styleFeat.featId)?.name ?? styleFeat.featId}`);
  for (const status of choiceStatus(character)) {
    if (!CREATION_CHOICE_KEYS.includes(status.key) || status.entries.length === 0) continue;
    const options = choiceOptionViews(character, status.key);
    const names = status.entries.map((e) => options.find((o) => o.id === parseInvocationEntry(e).id)?.name ?? e);
    featureParts.push(`${status.label}: ${names.join(', ')}`);
  }
  const expertise = SKILLS.filter((s) => effectiveSkillTraining(character, s.id).expertise).map((s) => s.name);
  if (expertise.length > 0) featureParts.push(`Expertise: ${expertise.join(', ')}`);
  const masteries = (character.weaponMasteries ?? []).map((id) => getWeapon(id)?.name ?? id);
  if (masteries.length > 0) featureParts.push(`Weapon Mastery: ${masteries.join(', ')}`);
  const hasFeatures = cls !== undefined && hasCreationFeatures(cls.id);
  const featureText = !hasFeatures
    ? 'Nothing to pick at level 1.'
    : featureParts.length > 0
      ? `${featureParts.join('. ')}.`
      : 'Nothing chosen yet.';

  // 5. Gear.
  const firstItems = itemNames.slice(0, 4).join(', ');
  const gold = (character.coins ? formatCopper(purseToCopper(character.coins)) : '0 GP');
  const gearText = `Starting package A${firstItems ? `: ${firstItems}${itemNames.length > 4 ? ', and more' : ''}` : ''}. ${gold}.`;

  // 6. Spells.
  const spellChoices = cls ? startingChoicesFor(cls.id)?.spells : undefined;
  const picked = cls ? character.spellcasting?.byClass?.[cls.id as keyof NonNullable<SpellcastingState['byClass']>] : undefined;
  let spellText = 'No spells at level 1.';
  if (spellChoices) {
    const parts: string[] = [];
    if (spellChoices.cantrips > 0) parts.push(plural((picked?.cantrips ?? []).length, 'cantrip'));
    if (spellChoices.spellbook !== null) parts.push(`${(picked?.spellbook ?? []).length} in your spellbook`);
    parts.push(`${(picked?.prepared ?? []).length} of ${spellChoices.prepared} prepared`);
    spellText = `${parts.join(', ')}.`;
  }

  const lines: Line[] = [
    { id: 'who', label: 'Who you are', text: who, target: 'class' },
    { id: 'abilities', label: 'Ability scores', text: abilityText, target: 'abilities' },
    { id: 'skills', label: 'Skills', text: skillText, target: 'skills' },
    { id: 'features', label: 'Class choices', text: featureText, target: hasFeatures ? 'features' : null },
    { id: 'gear', label: 'Gear', text: gearText, target: 'equipment' },
    { id: 'spells', label: 'Spells', text: spellText, target: spellChoices ? 'spells' : null },
  ];

  return (
    <section className={styles.quickSummary} aria-label="Quick build summary" data-testid="quick-summary">
      <p className={styles.hint}>Everything we could suggest is filled in. Change anything below.</p>
      <ol className={styles.quickLines}>
        {lines.map((line) => (
          <li key={line.id} className={styles.quickLine} data-testid={`quick-line-${line.id}`}>
            <div className={styles.quickLineText}>
              <strong>{line.label}</strong>
              <span>{line.text}</span>
            </div>
            {onEdit && line.target && (
              <button
                type="button"
                className={styles.quickChange}
                aria-label={`Change ${line.label.toLowerCase()}`}
                onClick={() => onEdit(line.target as ReviewEditTarget)}
              >
                Change
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
