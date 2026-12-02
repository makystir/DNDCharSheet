import { useState } from 'react';
import type { DmCampaign, DmChase, DmChaseParticipant, DmCustomMonster, DmEncounter } from '../../types/dm';
import { ESCAPE_FACTORS, type ChaseKind } from '../../data/dmg-chase';
import {
  addParticipant,
  createChase,
  dashLimit,
  highestPursuerPerception,
  leadPursuer,
  nextChaseRound,
  nextDashNeedsSave,
  participantFromCombatant,
  removeParticipant,
  rollComplication,
  setChaseKind,
  takeDash,
  undoDash,
  updateParticipant,
} from '../../logic/dm-chase';
import { createDefaultRng } from '../../logic/random';
import { Card } from '../shared/Card';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from './dm.module.css';
import enc from './encounter.module.css';

interface ChaseTrackerProps {
  encounter: DmEncounter;
  campaign: Pick<DmCampaign, 'party'>;
  customMonsters: readonly DmCustomMonster[];
  onCommit: (next: DmEncounter) => void;
}

/** Chase tracker (DMG 2024 "Chases"): distance, Dash count (3 + Con), complications and the escape check. */
export function ChaseTracker({ encounter, campaign, customMonsters, onCommit }: ChaseTrackerProps) {
  const chase = encounter.chase;
  const [pick, setPick] = useState('');
  const [role, setRole] = useState<DmChaseParticipant['role']>('pursuer');
  const [typedName, setTypedName] = useState('');
  const save = (next: DmChase | undefined) => {
    if (next) onCommit({ ...encounter, chase: next });
    else {
      const { chase: _gone, ...rest } = encounter;
      void _gone;
      onCommit(rest);
    }
  };
  const lead = chase ? leadPursuer(chase) : undefined;
  const perception = chase ? highestPursuerPerception(chase) : undefined;
  const available = encounter.combatants.filter((c) => !chase?.participants.some((p) => p.id === c.id));
  return (
    <Card>
      <details open={chase !== undefined}>
        <summary>Chase tracker</summary>
        <div className={styles.stack}>
          {!chase ? (
            <div className={styles.row}>
              <span className={styles.muted}>Run a chase next to this fight: distance, Dashes, complications and escape.</span>
              <button type="button" className={styles.btn} onClick={() => save(createChase('urban'))}>
                Start a chase
              </button>
            </div>
          ) : (
            <>
              <div className={styles.row}>
                <span className={enc.roundBadge}>Chase round {chase.round}</span>
                <label className={styles.fieldSm}>
                  <span className={styles.fieldLabel}>Complication table</span>
                  <select
                    className={styles.input}
                    aria-label="Chase complication table"
                    value={chase.kind}
                    onChange={(e) => save(setChaseKind(chase, e.target.value as ChaseKind))}
                  >
                    <option value="urban">Urban</option>
                    <option value="wilderness">Wilderness</option>
                  </select>
                </label>
                <button type="button" className={styles.btn} onClick={() => save(nextChaseRound(chase))}>
                  Next chase round
                </button>
                <button type="button" className={styles.btnDanger} onClick={() => save(undefined)}>
                  End chase
                </button>
              </div>

              <div className={styles.row}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Add from this encounter</span>
                  <select className={styles.input} aria-label="Chase participant" value={pick} onChange={(e) => setPick(e.target.value)}>
                    <option value="">Choose a combatant</option>
                    {available.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.fieldSm}>
                  <span className={styles.fieldLabel}>Role</span>
                  <select className={styles.input} aria-label="Chase role" value={role} onChange={(e) => setRole(e.target.value as DmChaseParticipant['role'])}>
                    <option value="pursuer">Pursuer</option>
                    <option value="quarry">Quarry</option>
                  </select>
                </label>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={pick === ''}
                  onClick={() => {
                    const c = encounter.combatants.find((x) => x.id === pick);
                    if (!c) return;
                    save(addParticipant(chase, participantFromCombatant(c, campaign, encounter, customMonsters, role)));
                    setPick('');
                  }}
                >
                  Add to chase
                </button>
              </div>
              <div className={styles.row}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Or add by name</span>
                  <input className={styles.input} maxLength={60} aria-label="Chase participant name" value={typedName} onChange={(e) => setTypedName(e.target.value)} />
                </label>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={typedName.trim() === ''}
                  onClick={() => {
                    save(addParticipant(chase, { id: crypto.randomUUID(), name: typedName.trim().slice(0, 60), role, conMod: null, dashes: 0 }));
                    setTypedName('');
                  }}
                >
                  Add by name
                </button>
              </div>

              {chase.participants.length === 0 && <span className={styles.muted}>No participants yet.</span>}
              <ul className={enc.lairList} aria-label="Chase participants">
                {chase.participants.map((p) => {
                  const limit = dashLimit(p.conMod);
                  return (
                    <li key={p.id} className={enc.card} data-testid="chase-participant">
                      <div className={styles.stack}>
                        <div className={styles.row}>
                          <strong>{p.name}</strong>
                          <span className={styles.chip}>{p.role === 'quarry' ? 'Quarry' : 'Pursuer'}</span>
                          {lead?.id === p.id && <span className={styles.chip}>Lead pursuer</span>}
                          <button type="button" className={styles.btnDanger} aria-label={`Remove ${p.name} from the chase`} onClick={() => save(removeParticipant(chase, p.id))}>
                            Remove
                          </button>
                        </div>
                        <div className={styles.row}>
                          <label className={styles.fieldXs}>
                            <span className={styles.fieldLabel}>Con modifier</span>
                            <input
                              className={styles.input}
                              type="number"
                              aria-label={`Constitution modifier for ${p.name}`}
                              value={p.conMod ?? ''}
                              placeholder="Required"
                              onChange={(e) =>
                                save(updateParticipant(chase, p.id, { conMod: e.target.value === '' ? null : Math.max(-5, Math.min(20, Math.trunc(Number(e.target.value)) || 0)) }))
                              }
                            />
                          </label>
                          {limit ? (
                            <span>
                              Dashes:{' '}
                              <CalculatedValue label={`Dash limit for ${p.name}`} breakdown={limit}>
                                {p.dashes}/{limit.total}
                              </CalculatedValue>
                            </span>
                          ) : (
                            <span className={styles.muted}>Type the Constitution modifier to get the Dash limit (3 + Con, minimum 1).</span>
                          )}
                          <button type="button" className={styles.btn} aria-label={`Dash for ${p.name}`} onClick={() => save(takeDash(chase, p.id))}>
                            Dash
                          </button>
                          <button type="button" className={styles.btn} disabled={p.dashes === 0} aria-label={`Undo a Dash for ${p.name}`} onClick={() => save(undoDash(chase, p.id))}>
                            Undo Dash
                          </button>
                          {p.role === 'pursuer' && (
                            <label className={styles.fieldXs}>
                              <span className={styles.fieldLabel}>Distance (ft)</span>
                              <input
                                className={styles.input}
                                type="number"
                                min={0}
                                aria-label={`Distance of ${p.name} from the quarry`}
                                value={p.distance ?? ''}
                                onChange={(e) =>
                                  save(updateParticipant(chase, p.id, { distance: e.target.value === '' ? undefined : Math.max(0, Math.trunc(Number(e.target.value)) || 0) }))
                                }
                              />
                            </label>
                          )}
                        </div>
                        {nextDashNeedsSave(p) && (
                          <span className={styles.chipWarn} role="status">
                            Past the Dash limit: each further Dash needs a DC 10 Constitution saving throw at the end of its turn, or the participant gains 1 Exhaustion level.
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className={enc.group}>
                <span className={enc.groupTitle}>Complication</span>
                <div className={styles.row}>
                  <button type="button" className={styles.btnPrimary} onClick={() => save(rollComplication(chase, createDefaultRng()))}>
                    Roll complication (1d12)
                  </button>
                  <span className={styles.muted}>
                    Each participant rolls at the end of its turn. A complication affects the next participant in the Initiative order.
                  </span>
                </div>
                {chase.lastComplication && (
                  <p data-testid="chase-complication">
                    <strong>{chase.lastComplication.roll}:</strong> {chase.lastComplication.text}
                  </p>
                )}
              </div>

              <div className={enc.group}>
                <span className={enc.groupTitle}>Escape check</span>
                <span>
                  On Initiative count 0 each round, the quarry makes a Dexterity (Stealth) check. If the quarry is never out of the lead
                  pursuer's sight, the check fails automatically. Otherwise it escapes if the total is greater than the highest Passive Perception
                  among the pursuers
                  {perception ? (
                    <>
                      : <strong>{perception.value}</strong> ({perception.of}).
                    </>
                  ) : (
                    <>. Passive Perception is not known for any pursuer yet.</>
                  )}
                </span>
                <ul className={enc.lairList} aria-label="Escape factors">
                  {ESCAPE_FACTORS.map((f) => (
                    <li key={f.factor}>
                      {f.factor}: {f.check}
                    </li>
                  ))}
                </ul>
                <span className={styles.muted}>DMG 2024, Chases: Ending a Chase, Escape Factors.</span>
              </div>
            </>
          )}
        </div>
      </details>
    </Card>
  );
}
