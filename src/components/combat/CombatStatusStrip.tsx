import { useState } from 'react';
import { Heart, Shield, Footprints, Brain, Eye, Lightbulb, Search } from 'lucide-react';
import { CONDITION_COLORS, CONDITION_COLOR_FALLBACK, getCondition } from '../../data/conditions';
import { exhaustionLevelOf } from '../../logic/conditions';
import { characterResources } from '../../logic/resources';
import { passivePerceptionBreakdown, passiveSkillBreakdown } from '../../logic/passive-checks';
import type { Character } from '../../types/character';
import { characterArmorClassBreakdown } from '../../logic/armor-class';
import { speedBreakdown } from '../../logic/species';
import { MovementSpeeds } from '../shared/MovementSpeeds';
import { getSpell } from '../../data/spells';
import {
  effectiveHp,
  hitPointMaxOf,
  effectiveTempHp,
  currentHpBreakdown,
  characterHitPointMaxBreakdown,
  effectiveConditionIds,
} from '../../logic/hit-points-state';
import { currentRound, initiativeResult, isInFight } from '../../logic/combat-round';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './CombatStatusStrip.module.css';
/**
 * Condition and resource chips shown before the rest fold behind one "+N more" button, so the sticky strip
 * stays short on a phone (UX report P13).
 */
const MAX_STRIP_CHIPS = 3;
export interface CombatStatusStripProps {
  character: Character;
  /**
   * Leave out Hit Points, Armor Class and Concentration. The app shell's vitals bar already shows them on
   * every page, so the Combat page drops the duplicate to keep the sticky area short.
   */
  omitVitals?: boolean;
}
/**
 * The always-visible glance at the top of the Combat page: hit points (with
 * temporary hit points), Armor Class, Speed, Passive Perception, the round and the player's
 * Initiative result while a fight is on, and the spell being concentrated on.
 * Read-only: every figure comes from the logic layer and carries its breakdown
 * tooltip. Editing happens in the cards below.
 */
export function CombatStatusStrip({ character, omitVitals = false }: CombatStatusStripProps) {
  const [expanded, setExpanded] = useState(false);
  const hp = effectiveHp(character);
  const max = hitPointMaxOf(character);
  const temp = effectiveTempHp(character);
  const currentBreakdown = currentHpBreakdown(character);
  const ac = characterArmorClassBreakdown(character);
  const speed = speedBreakdown(character);
  const passivePerception = passivePerceptionBreakdown(character);
  const passiveInsight = passiveSkillBreakdown(character, 'insight');
  const passiveInvestigation = passiveSkillBreakdown(character, 'investigation');
  const inFight = isInFight(character);
  const initiative = initiativeResult(character);
  const concentrating = character.concentration;
  // Active conditions (stored plus the read-only ones implied by 0 HP) so a Prone,
  // Frightened or Restrained badge is visible while attacking.
  const conditionIds = effectiveConditionIds(character);
  const exhaustion = exhaustionLevelOf(character);
  // Limited-use features (Rage, Second Wind, Channel Divinity ...): a compact
  // glance; spending and recovering stay on the Resources card.
  const resources = characterResources(character);
  const spellName = concentrating ? (getSpell(concentrating.spellId)?.name ?? concentrating.spellId) : null;
  const chips = [
    ...conditionIds.map((id) => {
      const colors = CONDITION_COLORS[id] ?? CONDITION_COLOR_FALLBACK;
      const name = getCondition(id)?.name ?? id;
      return (
        <span
          key={`condition-${id}`}
          className={styles.chip}
          style={{ backgroundColor: colors.bg, color: colors.text, borderColor: colors.bg }}
          data-testid={`strip-condition-${id}`}
        >
          {id === 'exhaustion' ? `${name} (${exhaustion})` : name}
        </span>
      );
    }),
    ...resources.map((r) => (
      <span key={`resource-${r.id}`} className={styles.chip} data-testid={`strip-resource-${r.id}`}>
        {r.name} {r.remaining}/{r.max}
      </span>
    )),
  ];
  const shownChips = expanded ? chips : chips.slice(0, MAX_STRIP_CHIPS);
  const hiddenCount = chips.length - MAX_STRIP_CHIPS;
  return (
    <div className={styles.strip} role="group" aria-label="Combat summary">
      {!omitVitals && (
        <>
          <span className={styles.stat}>
            <Heart size={16} aria-hidden="true" className={styles.icon} />
            <span className={styles.value} data-testid="strip-hp">
              {max === undefined || currentBreakdown === undefined ? (
                '-'
              ) : (
                <>
                  <CalculatedValue label="Current HP" breakdown={currentBreakdown}>
                    {hp ?? 0}
                  </CalculatedValue>
                  <span className={styles.slash} aria-hidden="true">
                    {' / '}
                  </span>
                  <CalculatedValue label="Max HP" breakdown={characterHitPointMaxBreakdown(character)}>
                    {max}
                  </CalculatedValue>
                </>
              )}
            </span>
            {temp > 0 && <span className={styles.temp} data-testid="strip-temp">+{temp} temp</span>}
            <span className={styles.srOnly}>Hit Points</span>
          </span>
          <span className={styles.stat}>
            <Shield size={16} aria-hidden="true" className={styles.icon} />
            <span className={styles.value} data-testid="strip-ac">
              <CalculatedValue label="Armor Class" breakdown={ac}>
                {ac.total}
              </CalculatedValue>
            </span>
            <span className={styles.srOnly}>Armor Class</span>
          </span>
        </>
      )}
      <span className={styles.stat}>
        <Footprints size={16} aria-hidden="true" className={styles.icon} />
        <span className={styles.value} data-testid="strip-speed">
          <CalculatedValue label="Speed" breakdown={speed}>
            {speed.total} ft
          </CalculatedValue>
        </span>
        <MovementSpeeds character={character} />
        <span className={styles.srOnly}>Speed</span>
      </span>
      <span className={styles.stat}>
        <Eye size={16} aria-hidden="true" className={styles.icon} />
        <span className={styles.value} data-testid="strip-passive-perception">
          <CalculatedValue label="Passive Perception" breakdown={passivePerception} />
        </span>
        <span className={styles.srOnly}>Passive Perception</span>
      </span>
      <span className={styles.stat}>
        <Lightbulb size={16} aria-hidden="true" className={styles.icon} />
        <span className={styles.value} data-testid="strip-passive-insight">
          <CalculatedValue label="Passive Insight" breakdown={passiveInsight} />
        </span>
        <span className={styles.srOnly}>Passive Insight</span>
      </span>
      <span className={styles.stat}>
        <Search size={16} aria-hidden="true" className={styles.icon} />
        <span className={styles.value} data-testid="strip-passive-investigation">
          <CalculatedValue label="Passive Investigation" breakdown={passiveInvestigation} />
        </span>
        <span className={styles.srOnly}>Passive Investigation</span>
      </span>
      {inFight && (
        <span className={styles.chip} data-testid="strip-round">
          Round {currentRound(character)}
          {initiative !== undefined ? ` · Init ${initiative}` : ''}
        </span>
      )}
      {!omitVitals && spellName && (
        <span className={styles.chip} data-testid="strip-concentration">
          <Brain size={14} aria-hidden="true" /> Concentrating: {spellName}
        </span>
      )}
      {shownChips}
      {hiddenCount > 0 && (
        <button
          type="button"
          className={styles.moreBtn}
          aria-expanded={expanded}
          data-testid="strip-more"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : `+${hiddenCount} more`}
        </button>
      )}
    </div>
  );
}
