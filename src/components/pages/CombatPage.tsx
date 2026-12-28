import { useState } from 'react';
import type { Character } from '../../types/character';
import { AffectingYouCard } from '../combat/AffectingYouCard';
import { AlliesCard } from '../combat/AlliesCard';
import { HitPointsCard } from '../combat/HitPointsCard';
import { ConcentrationCard } from '../combat/ConcentrationCard';
import { WeaponCards } from '../combat/WeaponCards';
import { PinnedQuickRow } from '../combat/PinnedQuickRow';
import { AmmoTracker } from '../combat/AmmoTracker';
import { SpellcastingQuickCard } from '../combat/SpellcastingQuickCard';
import { TurnOptionsCard } from '../combat/TurnOptionsCard';
import { QuickRulesCard } from '../combat/QuickRulesCard';
import { ResourcesCard } from '../combat/ResourcesCard';
import { HouseRuleIndicator } from '../combat/HouseRuleIndicator';
import { CombatStatusStrip } from '../combat/CombatStatusStrip';
import { CombatRoundCard } from '../combat/CombatRoundCard';
import { SavesPanel } from '../combat/SavesPanel';
import { characterResources } from '../../logic/resources';
import { anySpellcaster } from '../../logic/spellcasting';
import { combatGrantedSources } from '../../logic/granted-spells';
import { ScrollLink } from '../shared/ScrollLink';
import { AddButton } from '../shared/AddButton';
import { BalancedColumns, BalancedItem } from '../layout/BalancedColumns';
import styles from './CombatPage.module.css';

export interface CombatPageProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Optional app-level Toast sink (Concentration and damage results). */
  onNotify?: (message: string) => void;
  /**
   * True when the app shell's vitals bar already shows Hit Points, Armor Class and Concentration (UX report
   * P5), so the sticky strip leaves them out and stays short on a phone. Default false: the page then shows them.
   */
  vitalsInShell?: boolean;
}

/**
 * The Combat page: a reference for the player to use while the DM runs the fight.
 * The player resolves combat at the table, so the page does not run turns. Every
 * card must earn its place by being needed DURING a fight, and cards that do not
 * apply to this character right now hide themselves (Death Saves above 0 HP,
 * Concentration when not concentrating, Ammunition without an Ammunition weapon,
 * Spellcasting for a non-caster, Resources with none). Top to bottom:
 *  - a sticky strip with Speed, Passive Perception, the round and Initiative, and the conditions and
 *    resources (Hit Points, Armor Class and Concentration are in the shell's vitals bar);
 *  - the Fight card (round counter, Next round, Initiative roll);
 *  - the pinned quick row: the pinned weapons and spells as one-tap Attack, Damage and Cast buttons (audit I-1, decision D-1);
 *  - Status: one Hit Points card (damage, healing, Temp HP and, at 0 HP, death
 *    saves), the six saving throws as a row of chips, "Affecting you"
 *    (conditions and tracked effects, one line when empty), concentration,
 *    and Allies (companions and people from the Companions page, read-only);
 *  - Attacks: one card with a row per weapon plus Unarmed Strike, and ammunition;
 *  - Spells and turn options;
 *  - Resources: limited-use features and spell slots spent in a fight.
 *
 * Out-of-fight content lives elsewhere: Hit Dice and Short/Long Rest on the
 * Character Overview (rolling Initiative interrupts a rest, PHB 2024 L21256 /
 * L21485), the AC override and Initiative bonus in the Overview Vitals "Adjust"
 * section, and the Weapon Mastery chooser on Character > Class & Features (it
 * changes only on a Long Rest).
 *
 * Layout: the strip (with jump links on a narrow page) and the Fight card span
 * the page; below them, a wide page fills two balanced columns in this order:
 * Status, the situational cards (Affecting you, Concentration, Allies),
 * Resources (when there are any), Attacks, Spells and turn options. Resources sits above Attacks so Attacks
 * starts the second column and the columns come out near equal. A phone shows Attacks first (see narrowOrder).
 *
 * No rule is computed in this component: every number comes from the logic layer.
 */
export function CombatPage({ character, onChange, onNotify, vitalsInShell = false }: CombatPageProps) {

  // A caster, or a character with only granted spells (a Tiefling Fighter), has a Spellcasting card (audit A3).
  // The 'wielded two-handed' choice per weapon, shared by the Attacks card and the pinned quick row.
  const [twoHanded, setTwoHanded] = useState<Record<string, boolean>>({});
  // The condition picker is opened from the Affecting you card and from the button at the top of a narrow page.
  const [conditionPickerOpen, setConditionPickerOpen] = useState(false);
  const isCaster = anySpellcaster(character) || combatGrantedSources(character).length > 0;
  const hasResources = characterResources(character).length > 0;
  // Jump links (shown on narrow screens, where the page is one long column).
  const sections = [
    { id: 'combat-attacks-heading', label: 'Attacks' },
    { id: 'combat-spells-heading', label: isCaster ? 'Spells' : 'Turn options' },
    ...(hasResources ? [{ id: 'combat-resources-heading', label: 'Resources' }] : []),
    { id: 'combat-status-heading', label: 'Status' },
  ];

  return (
    <div className={styles.page}>
      {/* Stays at the top while scrolling (just below the vitals bar): the glance. The jump links scroll
          with the page so the sticky area stays short on a phone. */}
      <div className={styles.stickyTop}>
        <CombatStatusStrip character={character} omitVitals={vitalsInShell} />

      </div>
      {/* One quiet row: the opt-in rules note (read-only) and, on a narrow page, the jump links. */}
      <div className={styles.quietRow}>
        <HouseRuleIndicator houseRules={character.houseRules} compact />
        {/* Narrow and tablet widths only (hidden by CSS from 900px of page): Add condition is otherwise far down the page. */}
        <span className={styles.addConditionTop}>
          <AddButton label="Add a condition" onClick={() => setConditionPickerOpen(true)} />
        </span>
        <nav className={styles.jump} aria-label="Combat sections">
          {sections.map((s) => (
            <ScrollLink key={s.id} targetId={s.id} fallbackHref="#combat" className={styles.jumpLink}>
              {s.label}
            </ScrollLink>
          ))}
        </nav>
      </div>

      <CombatRoundCard character={character} onChange={onChange} />
      <PinnedQuickRow character={character} onChange={onChange} onNotify={onNotify} twoHanded={twoHanded} />

      {/* Wide page: two balanced columns, filled in this DOM order: HP and Saves, the situational status cards
          (Affecting you, Concentration, Allies; Affecting you always renders, so the item is never empty), Resources
          (when there are any), Attacks, turn options. Narrow page: one column in the order Attacks, Spells, Resources, Status,
          situational (narrowOrder), since those are what a turn needs. */}
      <BalancedColumns testId="combat-columns">
        <BalancedItem as="section" aria-labelledby="combat-status-heading" narrowOrder={4} testId="combat-item-status">
          <div className={styles.group}>
            <h2 id="combat-status-heading" className={styles.groupHeading} tabIndex={-1}>
              Status
            </h2>
            <HitPointsCard character={character} onChange={onChange} onNotify={onNotify} />
            <SavesPanel character={character} />
          </div>
        </BalancedItem>
        <BalancedItem narrowOrder={5} testId="combat-item-situational">
          <div className={styles.group}>
            <AffectingYouCard
              character={character}
              onChange={onChange}
              pickerOpen={conditionPickerOpen}
              onPickerOpenChange={setConditionPickerOpen}
            />
            <ConcentrationCard character={character} onChange={onChange} onNotify={onNotify} />
            <AlliesCard character={character} onChange={onChange} />
          </div>
        </BalancedItem>
        {/* The whole group hides (heading included) when the character has no
            limited-use features to track. */}
        {hasResources && (
          <BalancedItem
            as="section"
            aria-labelledby="combat-resources-heading"
            narrowOrder={3}
            testId="combat-item-resources"
          >
            <div className={styles.group}>
              <h2 id="combat-resources-heading" className={styles.groupHeading} tabIndex={-1}>
                Resources
              </h2>
              <ResourcesCard character={character} onChange={onChange} />
            </div>
          </BalancedItem>
        )}
        <BalancedItem as="section" aria-labelledby="combat-attacks-heading" narrowOrder={1} testId="combat-item-attacks">
          <div className={styles.group}>
            <h2 id="combat-attacks-heading" className={styles.groupHeading} tabIndex={-1}>
              Attacks
            </h2>
            <WeaponCards character={character} onChange={onChange} twoHanded={twoHanded} onTwoHandedChange={setTwoHanded} />
            <AmmoTracker character={character} onChange={onChange} />
          </div>
        </BalancedItem>
        <BalancedItem as="section" aria-labelledby="combat-spells-heading" narrowOrder={2} testId="combat-item-turn">
          <div className={styles.group}>
            <h2 id="combat-spells-heading" className={styles.groupHeading} tabIndex={-1}>
              {isCaster ? 'Spells and turn options' : 'Turn options'}
            </h2>
            <SpellcastingQuickCard character={character} onChange={onChange} onNotify={onNotify} />
            <TurnOptionsCard character={character} onChange={onChange} />
          </div>
        </BalancedItem>
      </BalancedColumns>
      {/* Hit Dice live on Character > Overview; the rest dialogs are also in the shell's Actions sheet. Point there instead of duplicating the controls here. */}
      <p className={styles.restPointer} data-testid="combat-rest-pointer">
        Resting? Hit Dice are on <a href="#character/identity">Character › Overview</a>. Rests: Quick tools, at the top of any page.
      </p>

      <QuickRulesCard />
    </div>
  );
}
