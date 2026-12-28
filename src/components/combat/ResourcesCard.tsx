import { useState, type ReactNode } from 'react';
import { Hourglass } from 'lucide-react';
import type { Character } from '../../types/character';
import {
  characterResources,
  isPointPool,
  rechargeLabel,
  regainResource,
  setResourceRemaining,
  spendResource,
  usesUnitLabel,
} from '../../logic/resources';
import type { ResourceState } from '../../logic/resources';
import { resolveResourceTooltip } from '../../logic/tooltip-content';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { FeatureActiveChips } from './FeatureActiveChips';
import styles from './ResourcesCard.module.css';

export interface ResourcesCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

/** Group heading: the class (with subclass names kept per row), Feats, or Eldritch Invocations. */
function groupLabel(state: ResourceState): string {
  if (state.sourceKind === 'feat') return 'Feats';
  if (state.sourceKind === 'invocation') return 'Eldritch Invocations';
  if (state.sourceKind === 'species') return 'Species spells';
  if (state.sourceKind === 'species-trait') return 'Species traits';
  return state.ownerName;
}

/** Other features that share this row's pool, so a row named for a later feature (Font of Inspiration) still names the base one (Bardic Inspiration). */
function sharedNames(state: ResourceState): string[] {
  return state.featureNames.filter((n) => n !== state.name && !state.name.startsWith(n));
}
/** One pool folded: the controls under a Details disclosure (audit I-1, decision D-1). Otherwise the children as they are. */
function LowerWrap({ folded, children }: { folded: boolean; children: ReactNode }) {
  if (!folded) return <>{children}</>;
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>Details</summary>
      {children}
    </details>
  );
}
/**
 * The editable Resources card (D1): per-use tracking for class, subclass, feat and
 * Eldritch Invocation features. This is the ONE place resources are edited; the
 * Overview mirrors them read-only. Everything (max, tooltips, recharge) comes
 * from logic/resources.ts; spent counts are stored on `character.resourcesSpent`.
 * Renders nothing when the character has no limited-use features.
 */
export function ResourcesCard({ character, onChange }: ResourcesCardProps) {
  // Amount typed for a points pool (Lay On Hands, Sorcery Points, Focus Points), by resource id (audit I-6a).
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const states = characterResources(character);
  if (states.length === 0) return null;

  const groups: Array<{ label: string; rows: ResourceState[] }> = [];
  for (const state of states) {
    const label = groupLabel(state);
    const group = groups.find((g) => g.label === label);
    if (group) group.rows.push(state);
    else groups.push({ label, rows: [state] });
  }

  // Audit I-1, decision D-1: with one pool (and no amount to type) the card folds to one line, Name n / max and Spend;
  // Regain, Remaining and the recharge notes sit under Details. A points pool keeps its Amount field in view.
  const folded = states.length === 1 && !isPointPool(states[0]);
  return (
    <Card>
      <div className={styles.stack}>
        {!folded && <SectionHeader icon={Hourglass} title="Resources" />}
        {!folded && <p className={styles.hint}>Limited-use features. Short and Long Rests restore them as the rules say.</p>}
        <FeatureActiveChips character={character} onChange={onChange} />
        {groups.map((group) => (
          <section key={group.label} className={styles.group} aria-label={`${group.label} resources`}>
            {!folded && <h3 className={styles.groupTitle}>{group.label}</h3>}
            <ul className={styles.list}>
              {group.rows.map((state) => {
                const tooltip = resolveResourceTooltip(character, state);
                const name = tooltip ? <ContentTooltip content={tooltip}>{state.name}</ContentTooltip> : state.name;
                const inputId = `resource-remaining-${state.id}`;
                const pool = isPointPool(state);
                const typed = Number.parseInt(amounts[state.id] ?? '', 10);
                // Spend and Regain use the typed amount when it is 2 or more; otherwise one, as before.
                const step = pool && Number.isFinite(typed) && typed > 1 ? typed : 1;
                const unitName = step === 1 ? 'use' : usesUnitLabel(state, step).toLowerCase();
                const spendButton = (
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={state.remaining <= 0}
                    aria-label={step === 1 ? `Spend one use of ${state.name}` : `Spend ${step} ${unitName} of ${state.name}`}
                    onClick={() => {
                      onChange(spendResource(character, state.id, step));
                      setAmounts((prev) => ({ ...prev, [state.id]: '' }));
                    }}
                  >
                    Spend
                  </button>
                );
                return (
                  <li key={state.id} className={styles.row} data-testid="resource-row">
                    <div className={styles.head}>
                      <span className={styles.name}>{name}</span>
                      {state.subclassName && <span className={styles.tag}>{state.subclassName}</span>}
                      <span className={styles.count} data-testid="resource-count">
                        {state.remaining} /{' '}
                        <CalculatedValue label={`${state.name} maximum`} breakdown={state.maxBreakdown}>
                          {state.max}
                        </CalculatedValue>{' '}
                        {usesUnitLabel(state, state.max)}
                        {state.dieSize !== undefined ? ` (d${state.dieSize})` : ''}
                      </span>
                      {folded && spendButton}
                    </div>
                    <LowerWrap folded={folded}>
                    <div className={styles.controls}>
                      {!folded && spendButton}
                      <button
                        type="button"
                        className={styles.btn}
                        disabled={state.spent <= 0}
                        aria-label={step === 1 ? `Regain one use of ${state.name}` : `Regain ${step} ${unitName} of ${state.name}`}
                        onClick={() => {
                          onChange(regainResource(character, state.id, step));
                          setAmounts((prev) => ({ ...prev, [state.id]: '' }));
                        }}
                      >
                        Regain
                      </button>
                      {pool && (
                        <>
                          <label className={styles.remainingLabel} htmlFor={`resource-amount-${state.id}`}>
                            Amount
                          </label>
                          <input
                            id={`resource-amount-${state.id}`}
                            className={styles.input}
                            type="number"
                            min={1}
                            max={state.max}
                            inputMode="numeric"
                            placeholder="1"
                            value={amounts[state.id] ?? ''}
                            aria-label={`Amount of ${state.name} to spend or regain`}
                            onChange={(e) => setAmounts((prev) => ({ ...prev, [state.id]: e.target.value }))}
                          />
                        </>
                      )}
                      <label className={styles.remainingLabel} htmlFor={inputId}>
                        Remaining
                      </label>
                      <input
                        id={inputId}
                        className={styles.input}
                        type="number"
                        min={0}
                        max={state.max}
                        value={state.remaining}
                        aria-label={`${state.name} remaining`}
                        onChange={(e) => {
                          if (e.target.value === '') return;
                          onChange(setResourceRemaining(character, state.id, Number(e.target.value)));
                        }}
                      />
                    </div>
                    {sharedNames(state).length > 0 && <p className={styles.note}>Also the pool for: {sharedNames(state).join(', ')}</p>}
                    <p className={styles.note}>Recharge: {rechargeLabel(state.recharge)}</p>
                    {state.uses.alsoRestoredBy && (
                      <p className={styles.note}>Also restored by: {state.uses.alsoRestoredBy}</p>
                    )}
                    {state.spendsFeatures.length > 0 && (
                      <p className={styles.note}>Spent by: {state.spendsFeatures.map((f) => f.name).join(', ')}</p>
                    )}
                    </LowerWrap>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  );
}
