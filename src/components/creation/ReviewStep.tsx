import type { ReactNode } from 'react';
import type { Character, InventoryItem, SpellcastingState } from '../../types/character';
import { ABILITIES, ABILITY_NAMES, SKILLS } from '../../types/character';
import { getClass } from '../../data/classes';
import { getSpecies } from '../../data/species';
import { getBackground } from '../../data/backgrounds';
import { getFeat } from '../../data/feats';
import { getWeapon } from '../../data/weapons';
import { getArmor } from '../../data/armor';
import { getEquipment } from '../../data/equipment';
import type { SpellId } from '../../data/spells';
import { classProficiencies, primaryClass } from '../../logic/classes';
import { toolProficiencyList } from '../../logic/tool-proficiencies';
import { abilityModifier, proficiencyBonusBreakdown } from '../../logic/abilities';
import { formatSigned, type Breakdown } from '../../logic/breakdown';
import { abilityScoreBreakdown, effectiveAbilityScores } from '../../logic/feats';
import { savingThrowProficiency } from '../../logic/saving-throws';
import { effectiveSkillTraining } from '../../logic/skills';
import { characterArmorClassBreakdown } from '../../logic/armor-class';
import { characterHitPointMaxBreakdown, hitPointMaxOf } from '../../logic/hit-points-state';
import { alertInitiativeBonus, initiativeBreakdown } from '../../logic/initiative';
import { passivePerceptionBreakdown } from '../../logic/passive-checks';
import { speedBreakdown } from '../../logic/species';
import { knownLanguages } from '../../logic/languages';
import { formatCopper, purseToCopper } from '../../logic/starting-equipment';
import { refundsBreakdown, soldBreakdown } from '../../logic/starting-equipment-plan';
import type { StartingPlan } from '../../logic/starting-equipment-plan';
import { CarriedWeight } from './CarriedWeight';
import { creationOpenItems } from '../../logic/creation-open-items';
import type { CreationOpenItem, ReviewEditTarget } from '../../logic/creation-open-items';
import { CREATION_CHOICE_KEYS, choiceStatus, parseInvocationEntry } from '../../logic/class-choices';
import { choiceOptionViews } from '../../logic/class-choice-options';
import {
  resolveArmorTooltip,
  resolveFeatTooltip,
  resolveItemTooltip,
  resolveLanguageTooltip,
  resolveSaveTooltip,
  resolveSkillTooltip,
  resolveSpeciesTraitTooltip,
  resolveWeaponTooltip,
} from '../../logic/tooltip-content';
import { TrainingList } from './TrainingList';
import { QuickSummary } from './QuickSummary';
import { CalculatedValue } from '../shared/CalculatedValue';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { SpellNameList } from '../shared/SpellName';
import { formatLanguage } from '../pages/sheet-helpers';
import styles from './CreationWizard.module.css';

export type { ReviewEditTarget };

export interface ReviewStepProps {
  /** The character as it would be created if the player pressed Finish now. */
  character: Character;
  /**
   * Every open item (required and warning). Defaults to the model's items for the character;
   * the wizard passes its own so equipment-choice warnings are included.
   */
  openItems?: CreationOpenItem[];
  /** How the starting coins add up (class gold + background gold - spent), for the Coins tooltip. */
  coinsBreakdown?: Breakdown;
  /** The starting equipment plan: what was merged, sold back and bought (house rules). Absent for a plain review. */
  startingPlan?: StartingPlan;
  /** Jump back to the step that owns a section. Omitted, no Edit links show. */
  onEdit?: (target: ReviewEditTarget) => void;
  /** Quick build: show the six-line summary with Change links above "At a glance". */
  quickSummary?: boolean;
}

const itemName = (item: InventoryItem): string =>
  item.name ??
  (item.catalogId
    ? (getWeapon(item.catalogId)?.name ?? getArmor(item.catalogId)?.name ?? getEquipment(item.catalogId)?.name)
    : undefined) ??
  'Item';

const itemTooltip = (item: InventoryItem) =>
  resolveWeaponTooltip(item) ?? resolveArmorTooltip(item) ?? resolveItemTooltip(item);

/**
 * Wizard "Review" step: the character as it will be created, laid out like a
 * first look at the sheet. The numbers a player uses first (Hit Points, Armor
 * Class, Speed, Initiative, Passive Perception, Proficiency Bonus) lead, then
 * abilities, proficiencies, origin (feat, species traits, languages), spells,
 * equipment and gold, details, and the "Still open" list. Every number carries
 * its breakdown tooltip and every named rule its content tooltip. Each section
 * has an Edit link back to the step that owns it. "Still open" lists required
 * choices (the wizard blocks Finish on them) and warnings, each with an Edit button.
 */
export function ReviewStep({ character, openItems, coinsBreakdown, startingPlan, onEdit, quickSummary }: ReviewStepProps) {
  const cls = getClass(primaryClass(character)?.id);
  const species = getSpecies(character.species?.id);
  const background = getBackground(character.backgroundSelection?.id);
  const feat = background ? getFeat(background.originFeatId) : undefined;
  const versatileFeat = character.species?.id === 'human' ? getFeat(character.species.versatileFeat ?? '') : undefined;
  const scores = effectiveAbilityScores(character);
  const open = openItems ?? creationOpenItems(character);
  const requiredOpen = open.filter((i) => i.kind === 'required');
  const warningOpen = open.filter((i) => i.kind === 'warning');
  // Tools: the class's (Rogue, Monk, ...) and the background's, saved as tool proficiencies (FLOW-22).
  // Armor and weapons include what a Divine / Primal Order grants (Protector, Warden).
  const profs = classProficiencies(character);
  // Also the tools the Bard, Monk and Origin feats pick (Crafter, Musician, Skilled), by name.
  const tools = toolProficiencyList(character);

  const savingThrows = ABILITIES.filter((a) => savingThrowProficiency(character, a).proficient);
  const skills = SKILLS.map((s) => ({ skill: s, training: effectiveSkillTraining(character, s.id) })).filter(
    (r) => r.training.proficient,
  );
  const languages = knownLanguages(character);

  const sc: SpellcastingState = character.spellcasting ?? {};
  const spells = cls ? sc.byClass?.[cls.id as keyof NonNullable<SpellcastingState['byClass']>] : undefined;
  const spellGroups: { label: string; ids: SpellId[] | undefined }[] = [
    { label: 'Cantrips', ids: spells?.cantrips },
    { label: 'Spellbook', ids: spells?.spellbook },
    { label: 'Prepared', ids: spells?.prepared },
  ].filter((g) => (g.ids ?? []).length > 0);

  const hasHp = hitPointMaxOf(character) !== undefined;
  const ac = characterArmorClassBreakdown(character);
  const speed = speedBreakdown(character);
  const init = initiativeBreakdown(scores, character.initiativeBonus, undefined, alertInitiativeBonus(character));
  const pp = passivePerceptionBreakdown(character);
  const pb = proficiencyBonusBreakdown(character.level);
  const purse = character.coins ? formatCopper(purseToCopper(character.coins)) : '0 GP';
  const inventory = character.inventory ?? [];
  const wornIds = new Set([character.equipped?.armorItemId, character.equipped?.shieldItemId].filter(Boolean));
  const readyIds = new Set(character.equipped?.weaponItemIds ?? []);

  // Level 1 class-feature picks (Class Features step), one plain line each.
  const featureLines: string[] = [];
  const styleFeat = (character.advancement?.feats ?? []).find((f) => f.grantedBy !== undefined);
  if (styleFeat) featureLines.push(`Fighting Style: ${getFeat(styleFeat.featId)?.name ?? styleFeat.featId}`);
  for (const status of choiceStatus(character)) {
    if (!CREATION_CHOICE_KEYS.includes(status.key) || status.entries.length === 0) continue;
    const options = choiceOptionViews(character, status.key);
    const names = status.entries.map((e) => options.find((o) => o.id === parseInvocationEntry(e).id)?.name ?? e);
    featureLines.push(`${status.label}: ${names.join(', ')}`);
  }
  const expertiseNames = SKILLS.filter((s) => effectiveSkillTraining(character, s.id).expertise).map((s) => s.name);
  if (expertiseNames.length > 0) featureLines.push(`Expertise: ${expertiseNames.join(', ')}`);
  if ((character.weaponMasteries ?? []).length > 0) {
    featureLines.push(`Weapon Mastery: ${(character.weaponMasteries ?? []).map((id) => getWeapon(id)?.name ?? id).join(', ')}`);
  }

  const section = (title: string, target: ReviewEditTarget | null, children: ReactNode) => (
    <section className={styles.reviewSection} aria-label={title}>
      <div className={styles.reviewHead}>
        <h3 className={styles.guidanceTitle}>{title}</h3>
        {onEdit && target && (
          <button
            type="button"
            className={styles.bgChoose}
            aria-label={`Edit ${title.toLowerCase()}`}
            onClick={() => onEdit(target)}
          >
            Edit
          </button>
        )}
      </div>
      {children}
    </section>
  );

  const openRow = (item: CreationOpenItem) => (
    <li key={item.id} data-testid={`review-open-${item.id}`}>
      {item.label}: {item.reason}
      {onEdit && (
        <>
          {' '}
          <button
            type="button"
            className={styles.bgChoose}
            aria-label={`Edit ${item.label}`}
            onClick={() => onEdit(item.editTarget)}
          >
            Edit
          </button>
        </>
      )}
    </li>
  );

  const details = [
    character.alignment ? `Alignment: ${character.alignment}` : null,
    character.age ? `Age: ${character.age}` : null,
    character.height ? `Height: ${character.height}` : null,
    character.weight ? `Weight: ${character.weight}` : null,
    character.eyes ? `Eyes: ${character.eyes}` : null,
    character.hair ? `Hair: ${character.hair}` : null,
    character.skin ? `Skin: ${character.skin}` : null,
    character.faith ? `Faith: ${character.faith}` : null,
  ].filter((x): x is string => x !== null);

  return (
    <div className={styles.grantedPanel} aria-label="Character summary">
      <div className={styles.reviewHead}>
        <h3 className={styles.guidanceTitle}>{character.name || 'Unnamed character'}</h3>
        {onEdit && (
          <button type="button" className={styles.bgChoose} aria-label="Edit name" onClick={() => onEdit('details')}>
            Edit
          </button>
        )}
      </div>
      <p className={styles.hint}>
        Level 1{' '}
        {[species?.name, cls?.name, background ? `${background.name} background` : undefined]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {quickSummary && <QuickSummary character={character} itemNames={inventory.map(itemName)} onEdit={onEdit} />}

      {section(
        'At a glance',
        null,
        <dl className={styles.reviewStats} data-testid="review-glance">
          <div>
            <dt>Hit Points</dt>
            <dd>
              {hasHp ? <CalculatedValue label="Hit Point Maximum" breakdown={characterHitPointMaxBreakdown(character)} /> : '-'}
            </dd>
          </div>
          <div>
            <dt>Armor Class</dt>
            <dd>
              <CalculatedValue label="Armor Class" breakdown={ac} />
            </dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd>
              <CalculatedValue label="Speed" breakdown={speed}>
                {speed.total} ft
              </CalculatedValue>
            </dd>
          </div>
          <div>
            <dt>Initiative</dt>
            <dd>
              <CalculatedValue label="Initiative" breakdown={init}>
                {formatSigned(init.total)}
              </CalculatedValue>
            </dd>
          </div>
          <div>
            <dt>Passive Perception</dt>
            <dd>
              <CalculatedValue label="Passive Perception" breakdown={pp} />
            </dd>
          </div>
          <div>
            <dt>Proficiency Bonus</dt>
            <dd>
              <CalculatedValue label="Proficiency Bonus" breakdown={pb}>
                {formatSigned(pb.total)}
              </CalculatedValue>
            </dd>
          </div>
        </dl>,
      )}

      {/* What blocks finishing comes right after the summary, not after the long detail list. */}
      <h3 className={styles.guidanceTitle}>To do</h3>
      {requiredOpen.length === 0 && warningOpen.length === 0 ? (
        <p className={styles.hint} data-testid="review-open">
          Everything is set.
        </p>
      ) : (
        <div data-testid="review-open">
          {requiredOpen.length > 0 && (
            <>
              <p className={styles.hint}>Needed before you can finish:</p>
              <ul className={styles.grantedList} aria-label="To do">
                {requiredOpen.map((item) => openRow(item))}
              </ul>
            </>
          )}
          {warningOpen.length > 0 && (
            <>
              <p className={styles.hint}>These are reminders. They do not block finishing, but your character starts without them. You can finish them later from To do or the Overview:</p>
              <ul className={styles.grantedList} aria-label="Warnings" data-testid="review-warnings">
                {warningOpen.map((item) => openRow(item))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* The summary above is the six-line view. The rest is one tap away, each part with its Edit button. */}
      <details className={styles.optionalDetails} data-testid="review-full-details">
        <summary className={styles.optionalDetailsSummary}>Full details: ability scores, proficiencies, gear and story</summary>
      {section(
        'Ability scores',
        'abilities',
        <ul className={styles.grantedList} aria-label="Ability scores">
          {ABILITIES.map((ability) => {
            const mod = abilityModifier(scores[ability]);
            const modBreakdown: Breakdown = {
              total: mod,
              components: [{ label: 'From score', value: mod }],
              note: `Score ${scores[ability]}`,
            };
            return (
              <li key={ability}>
                {ABILITY_NAMES[ability]}{' '}
                <CalculatedValue label={`${ABILITY_NAMES[ability]} Score`} breakdown={abilityScoreBreakdown(character, ability)}>
                  {scores[ability]}
                </CalculatedValue>{' '}
                (
                <CalculatedValue label={`${ABILITY_NAMES[ability]} Modifier`} breakdown={modBreakdown}>
                  {formatSigned(mod)}
                </CalculatedValue>
                )
              </li>
            );
          })}
        </ul>,
      )}

      {section(
        'Proficiencies',
        'skills',
        <>
          <p className={styles.hint} data-testid="review-saves">
            Saving throws:{' '}
            {savingThrows.length > 0
              ? savingThrows.map((a, i) => (
                  <span key={a}>
                    {i > 0 && ' & '}
                    <MaybeContentTooltip content={resolveSaveTooltip(a, character)} ariaLabel={`About ${ABILITY_NAMES[a]} saving throw`}>
                      {ABILITY_NAMES[a]}
                    </MaybeContentTooltip>
                  </span>
                ))
              : 'None'}
          </p>
          <ul className={styles.grantedList} aria-label="Skill proficiencies">
            {skills.length === 0 && <li>None</li>}
            {skills.map(({ skill, training }) => (
              <li key={skill.id}>
                <MaybeContentTooltip content={resolveSkillTooltip(skill.id, character)} ariaLabel={`About ${skill.name}`}>
                  {skill.name}
                </MaybeContentTooltip>
                {training.sourceLabel ? ` (${training.sourceLabel})` : ''}
              </li>
            ))}
          </ul>
          <p className={styles.hint} data-testid="review-tools">
            Tools: {tools.length > 0 ? tools.join(', ') : 'None'}
          </p>
          {cls && (
            <p className={styles.hint}>
              {profs.armor.length > 0 && (
                <>
                  Armor: <TrainingList entries={profs.armor} />.{' '}
                </>
              )}
              {profs.weapons.length > 0 && (
                <>
                  Weapons: <TrainingList entries={profs.weapons} />.
                </>
              )}
            </p>
          )}
        </>,
      )}

      {section(
        'Origin',
        'background',
        <ul className={styles.grantedList} aria-label="Origin">
          {feat && (
            <li>
              Origin feat:{' '}
              <MaybeContentTooltip content={resolveFeatTooltip(feat.id)} ariaLabel={`About ${feat.name}`}>
                {feat.name}
              </MaybeContentTooltip>
            </li>
          )}
          {versatileFeat && (
            <li data-testid="review-versatile">
              Versatile feat:{' '}
              <MaybeContentTooltip content={resolveFeatTooltip(versatileFeat.id)} ariaLabel={`About ${versatileFeat.name}`}>
                {versatileFeat.name}
              </MaybeContentTooltip>
            </li>
          )}
          {species && (
            <li>
              {species.name} traits:{' '}
              {species.traits.map((t, i) => (
                <span key={t.name}>
                  {i > 0 && ', '}
                  <MaybeContentTooltip content={resolveSpeciesTraitTooltip(t, species.name)} ariaLabel={`About ${t.name}`}>
                    {t.name}
                  </MaybeContentTooltip>
                </span>
              ))}
            </li>
          )}
          <li data-testid="review-languages">
            Languages:{' '}
            {languages.map((l, i) => (
              <span key={l}>
                {i > 0 && ', '}
                <MaybeContentTooltip content={resolveLanguageTooltip(l)} ariaLabel={`About ${formatLanguage(l)}`}>
                  {formatLanguage(l)}
                </MaybeContentTooltip>
              </span>
            ))}
          </li>
        </ul>,
      )}

      {featureLines.length > 0 &&
        section(
          'Class features',
          'features',
          <ul className={styles.grantedList} aria-label="Class feature picks" data-testid="review-class-features">
            {featureLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>,
        )}

      {spellGroups.length > 0 &&
        section(
          'Spells',
          'spells',
          <ul className={styles.grantedList} aria-label="Spells chosen">
            {spellGroups.map((g) => (
              <li key={g.label}>
                {g.label}: <SpellNameList ids={g.ids ?? []} />
              </li>
            ))}
          </ul>,
        )}

      {section(
        'Equipment',
        'equipment',
        <>
          <p className={styles.hint} data-testid="review-gold">
            Coins:{' '}
            {coinsBreakdown ? (
              <CalculatedValue label="Coins" breakdown={coinsBreakdown}>
                {purse}
              </CalculatedValue>
            ) : (
              purse
            )}
          </p>
          {startingPlan && <StartingChanges plan={startingPlan} />}
          <p className={styles.hint} data-testid="review-carried">
            <CarriedWeight character={character} />
          </p>
          <ul className={styles.grantedList} aria-label="Equipment">
            {inventory.length === 0 && <li>None</li>}
            {inventory.map((item) => (
              <li key={item.id}>
                <MaybeContentTooltip content={itemTooltip(item)} ariaLabel={`About ${itemName(item)}`}>
                  {itemName(item)}
                </MaybeContentTooltip>
                {item.quantity > 1 ? ` × ${item.quantity}` : ''}
                {wornIds.has(item.id) ? ' (worn)' : readyIds.has(item.id) ? ' (equipped)' : ''}
              </li>
            ))}
          </ul>
        </>,
      )}

      {section(
        'Details',
        'details',
        <>
          <p className={styles.hint} data-testid="review-details">
            {details.length > 0 ? details.join(' · ') : 'Nothing filled in yet. That is fine; you can add it on the sheet.'}
          </p>
          {character.personality && <p className={styles.hint}>{character.personality}</p>}
          {(
            [
              ['Ideal', character.ideal],
              ['Flaw', character.flaw],
              ['Short-term goal', character.shortTermGoal],
              ['Long-term goal', character.longTermGoal],
            ] as const
          )
            .filter(([, v]) => v && v.trim() !== '')
            .map(([label, v]) => (
              <p key={label} className={styles.hint} data-testid={`review-${label.toLowerCase().replaceAll(' ', '-')}`}>
                <strong>{label}:</strong> {v}
              </p>
            ))}
        </>,
      )}
      </details>

    </div>
  );
}

/**
 * What the starting-equipment house rules changed: duplicates merged and refunded, items sold back, gear
 * bought, and the purse. Marks the inventory as customized when the player sold something back.
 */
function StartingChanges({ plan }: { plan: StartingPlan }) {
  const sold = plan.lines.filter((l) => l.sold > 0);
  const nothing = plan.dropped.length === 0 && plan.keptDuplicates.length === 0 && sold.length === 0 && plan.purchases.length === 0;
  if (nothing) return null;
  return (
    <div data-testid="review-start-changes">
      {plan.customized && (
        <p className={styles.hint} data-testid="review-customized">
          <strong>Customized inventory:</strong> you sold starting gear back and bought your own.
        </p>
      )}
      {plan.dropped.length > 0 && (
        <>
          <p className={styles.hint}>Duplicates merged (the background copy was dropped and refunded):</p>
          <ul className={styles.grantedList} aria-label="Merged duplicates">
            {plan.dropped.map((d) => (
              <li key={d.key}>
                {d.name}
                {d.quantity > 1 ? ` × ${d.quantity}` : ''}: refund{' '}
                <CalculatedValue label={` refund`} breakdown={d.breakdown}>
                  {formatCopper(d.refundCopper)}
                </CalculatedValue>
              </li>
            ))}
          </ul>
          <p className={styles.hint}>
            Total refunded:{' '}
            <CalculatedValue label="Duplicate refunds" breakdown={refundsBreakdown(plan)}>
              {formatCopper(plan.purse.refundCopper)}
            </CalculatedValue>
          </p>
        </>
      )}
      {plan.keptDuplicates.map((k) => (
        <p key={k.name} className={styles.hint} role="note">
          {k.note}
        </p>
      ))}
      {sold.length > 0 && (
        <>
          <p className={styles.hint}>Sold back:</p>
          <ul className={styles.grantedList} aria-label="Sold back">
            {sold.map((l) => (
              <li key={l.key}>
                {l.name}
                {l.sold > 1 ? ` × ${l.sold}` : ''}:{' '}
                {l.breakdown ? (
                  <CalculatedValue label={` sold for`} breakdown={l.breakdown}>
                    {formatCopper(l.soldCopper)}
                  </CalculatedValue>
                ) : (
                  formatCopper(l.soldCopper)
                )}
              </li>
            ))}
          </ul>
          <p className={styles.hint}>
            Total sold back:{' '}
            <CalculatedValue label="Sold back" breakdown={soldBreakdown(plan)}>
              {formatCopper(plan.purse.soldCopper)}
            </CalculatedValue>
          </p>
        </>
      )}
      {plan.purchases.length > 0 && (
        <>
          <p className={styles.hint}>Bought:</p>
          <ul className={styles.grantedList} aria-label="Bought">
            {plan.purchases.map((b) => (
              <li key={b.key}>
                {b.name} × {b.count}: {formatCopper(b.costCopper)}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
