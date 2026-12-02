import { useState } from 'react';
import type { DmCombatAbility, DmCombatant, DmEncounter, DmMonsterEntry } from '../../types/dm';
import { abilityMax } from '../../logic/dm-abilities';
import {
  addEffect,
  isInLair,
  removeEffect,
  resetAbilities,
  restoreAbility,
  rollRecharge,
  setActsAfter,
  setInLair,
  setOngoing,
  setReactionUsed,
  spendAbility,
  toggleLairUsed,
} from '../../logic/dm-encounter';
import { createDefaultRng } from '../../logic/random';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './dm.module.css';
import enc from './encounter.module.css';

interface StatusProps {
  encounter: DmEncounter;
  combatant: DmCombatant;
  isActive: boolean;
  /** Lair actions from the creature's stat block, when it has any. */
  lairActions?: readonly DmMonsterEntry[];
  onCommit: (next: DmEncounter) => void;
  onNotify: (text: string) => void;
}

/** Pips for an X/Day ability: filled = still available. The count is a calculated value, so it explains itself. */
function UsesRow({ a, inLair, c, encounter, onCommit }: { a: DmCombatAbility; inLair: boolean; c: DmCombatant; encounter: DmEncounter; onCommit: (e: DmEncounter) => void }) {
  const max = abilityMax(a, inLair);
  const left = Math.max(0, max - a.used);
  return (
    <div className={enc.abilityRow} data-testid="ability-row">
      <strong>{a.name}</strong>
      <span className={enc.pips} aria-hidden="true">
        {Array.from({ length: Math.min(max, 12) }, (_, i) => (
          <span key={i} className={i < left ? enc.pip : `${enc.pip} ${enc.pipUsed}`} />
        ))}
      </span>
      <CalculatedValue
        label={`${a.name} uses left`}
        breakdown={{
          total: left,
          components: [
            { label: inLair && a.maxLair !== undefined ? 'Uses in the lair' : 'Uses per Long Rest', value: max },
            { label: 'Spent', value: -a.used },
          ],
          note: 'X/Day: the creature must finish a Long Rest to regain expended uses (Monster Manual 2024, Limited Usage).',
        }}
      >
        {left}/{max}
      </CalculatedValue>
      <button
        type="button"
        className={styles.btn}
        disabled={left === 0}
        aria-label={`Use ${a.name} for ${c.name}`}
        onClick={() => onCommit(spendAbility(encounter, c.id, a.id))}
      >
        Use
      </button>
      <button
        type="button"
        className={styles.btn}
        disabled={a.used === 0}
        aria-label={`Give back a use of ${a.name} for ${c.name}`}
        onClick={() => onCommit(restoreAbility(encounter, c.id, a.id))}
      >
        Undo use
      </button>
    </div>
  );
}

function RechargeRow({ a, c, isActive, encounter, onCommit, onNotify }: { a: DmCombatAbility; c: DmCombatant; isActive: boolean; encounter: DmEncounter; onCommit: (e: DmEncounter) => void; onNotify: (t: string) => void }) {
  const ready = a.available !== false;
  return (
    <div className={enc.abilityRow} data-testid="ability-row">
      <strong>{a.name}</strong>
      <span className={styles.chip}>Recharge {a.rechargeText}</span>
      <span className={ready ? styles.chip : styles.chipWarn}>{ready ? 'Ready' : 'Spent'}</span>
      {ready ? (
        <button type="button" className={styles.btn} aria-label={`Use ${a.name} for ${c.name}`} onClick={() => onCommit(spendAbility(encounter, c.id, a.id))}>
          Use
        </button>
      ) : (
        <>
          <button
            type="button"
            className={isActive ? styles.btnPrimary : styles.btn}
            aria-label={`Roll recharge for ${a.name} on ${c.name}`}
            onClick={() => {
              const out = rollRecharge(encounter, c.id, a.id, createDefaultRng());
              if (!out) return;
              onNotify(`${c.name} rolled ${out.result.roll} for ${a.name}: ${out.result.recharged ? 'recharged' : 'not recharged'}.`);
              onCommit(out.encounter);
            }}
          >
            Roll recharge (1d6)
          </button>
          <button type="button" className={styles.btn} aria-label={`Mark ${a.name} ready for ${c.name}`} onClick={() => onCommit(restoreAbility(encounter, c.id, a.id))}>
            Mark ready
          </button>
        </>
      )}
    </div>
  );
}

/** What is visible on the combatant card for the new tracking: abilities, lair actions, effects, reaction, ongoing effect. */
export function CombatantStatus({ encounter, combatant: c, isActive, lairActions, onCommit, onNotify }: StatusProps) {
  const running = encounter.status === 'running';
  const abilities = c.abilities ?? [];
  const inLair = isInLair(c);
  const hasLairBits = (lairActions?.length ?? 0) > 0 || abilities.some((a) => a.maxLair !== undefined);
  const effects = c.effects ?? [];
  const lairUsed = new Set(c.lairUsed ?? []);
  const showOngoing = running && isActive && c.ongoing !== undefined && c.ongoing.trim() !== '';
  if (!running && abilities.length === 0 && !hasLairBits && effects.length === 0) return null;
  return (
    <>
      {showOngoing && (
        <div className={enc.alert} role="status" data-testid="ongoing-banner">
          <span>
            <strong>Ongoing at the start of {c.name}'s turn:</strong> {c.ongoing}{' '}
            <span className={styles.muted}>(reminder only; apply it yourself)</span>
          </span>
        </div>
      )}

      {abilities.length > 0 && (
        <div className={enc.alert} data-testid="abilities-panel">
          <div className={styles.stack}>
            {abilities.map((a) =>
              a.kind === 'uses' ? (
                <UsesRow key={a.id} a={a} inLair={inLair} c={c} encounter={encounter} onCommit={onCommit} />
              ) : (
                <RechargeRow key={a.id} a={a} c={c} isActive={isActive} encounter={encounter} onCommit={onCommit} onNotify={onNotify} />
              ),
            )}
            <span className={styles.row}>
              <button type="button" className={styles.btn} aria-label={`Long Rest for ${c.name}`} onClick={() => onCommit(resetAbilities(encounter, c.id))}>
                Long Rest: refill all
              </button>
              <span className={styles.muted}>Uses are never refilled automatically.</span>
            </span>
          </div>
        </div>
      )}

      {hasLairBits && (
        <div className={enc.alert} data-testid="lair-panel">
          <div className={styles.stack}>
            <label className={enc.checkRow}>
              <input
                type="checkbox"
                checked={inLair}
                aria-label={`In Lair for ${c.name}`}
                onChange={(e) => onCommit(setInLair(encounter, c.id, e.target.checked))}
              />{' '}
              In its lair
            </label>
            {inLair && (lairActions?.length ?? 0) > 0 && (
              <>
                <strong>Lair actions</strong>
                <span className={styles.muted}>Reminder only. Timing is not tracked.</span>
                <ul className={enc.lairList} aria-label={`Lair actions for ${c.name}`}>
                  {(lairActions ?? []).map((l, i) => (
                    <li key={`${i}-${l.name}`}>
                      <label className={enc.checkRow}>
                        <input
                          type="checkbox"
                          checked={lairUsed.has(i)}
                          aria-label={`Used this round: ${l.name || `lair action ${i + 1}`}`}
                          onChange={() => onCommit(toggleLairUsed(encounter, c.id, i))}
                        />{' '}
                        <span>
                          <strong>{l.name}</strong> <span className={enc.lairText}>{l.description}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <span className={styles.muted}>Used-this-round ticks clear when a new round begins.</span>
              </>
            )}
          </div>
        </div>
      )}

      {(effects.length > 0 || (running && c.reactionUsed === true)) && (
        <div className={styles.chips}>
          {running && c.reactionUsed === true && <span className={styles.chip}>Reaction used</span>}
          {effects.map((fx) => (
            <span key={fx.id} className={enc.chipGroup}>
              <span className={enc.chipName}>
                {fx.label}
                {fx.rounds !== undefined ? ` (${fx.rounds})` : ''}
              </span>
              <button
                type="button"
                className={enc.chipRemove}
                aria-label={`End effect ${fx.label} on ${c.name}`}
                title="End effect"
                onClick={() => onCommit(removeEffect(encounter, c.id, fx.id))}
              >
                x
              </button>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

interface ControlsProps {
  encounter: DmEncounter;
  combatant: DmCombatant;
  onCommit: (next: DmEncounter) => void;
}

/** Controls in the card's More panel: effect timers, reaction, ongoing effect and the "acts after" link. */
export function CombatantTrackingControls({ encounter, combatant: c, onCommit }: ControlsProps) {
  const [label, setLabel] = useState('');
  const [rounds, setRounds] = useState('');
  const others = encounter.combatants.filter((o) => o.id !== c.id);
  return (
    <div className={enc.group}>
      <span className={enc.groupTitle}>Tracking</span>
      <div className={styles.row}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Effect</span>
          <input
            className={styles.input}
            maxLength={60}
            placeholder="For example: Hunter's Mark"
            aria-label={`Effect label for ${c.name}`}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <label className={styles.fieldSm}>
          <span className={styles.fieldLabel}>Rounds</span>
          <input
            className={styles.input}
            type="number"
            min={1}
            placeholder="Open"
            aria-label={`Effect rounds for ${c.name}`}
            value={rounds}
            onChange={(e) => setRounds(e.target.value)}
          />
        </label>
        <button
          type="button"
          className={styles.btn}
          disabled={label.trim() === ''}
          onClick={() => {
            onCommit(addEffect(encounter, c.id, label, rounds.trim() === '' ? undefined : Number(rounds)));
            setLabel('');
            setRounds('');
          }}
        >
          Add effect
        </button>
      </div>
      <span className={styles.muted}>
        A timed effect loses one round when each new round begins. The books set no standard duration, so this is a reminder only.
      </span>
      <label className={enc.checkRow}>
        <input
          type="checkbox"
          checked={c.reactionUsed === true}
          onChange={(e) => onCommit(setReactionUsed(encounter, c.id, e.target.checked))}
        />{' '}
        Reaction used (comes back at the start of its next turn)
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Ongoing damage or effect (shown at the start of its turn)</span>
        <input
          key={`ongoing-${c.id}-${c.ongoing ?? ''}`}
          className={styles.input}
          maxLength={120}
          placeholder="For example: 1d6 acid"
          aria-label={`Ongoing effect for ${c.name}`}
          defaultValue={c.ongoing ?? ''}
          onBlur={(e) => onCommit(setOngoing(encounter, c.id, e.currentTarget.value))}
        />
      </label>
      {others.length > 0 && (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Acts after (for a summon or companion)</span>
          <select
            className={styles.input}
            aria-label={`Acts after for ${c.name}`}
            value={c.actsAfterId ?? ''}
            onChange={(e) => onCommit(setActsAfter(encounter, c.id, e.target.value === '' ? null : e.target.value))}
          >
            <option value="">Own Initiative</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {c.actsAfterId !== undefined && <span className={styles.muted}>Sorting puts this combatant directly after the one chosen.</span>}
    </div>
  );
}
