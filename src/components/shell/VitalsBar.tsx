import { useLayoutEffect, useMemo, useRef } from 'react';
import { Brain, Heart, Plus, Shield, Sparkles, Wrench } from 'lucide-react';
import type { Character } from '../../types/character';
import { characterArmorClassBreakdown } from '../../logic/armor-class';
import { characterHitPointMaxBreakdown, currentHpBreakdown } from '../../logic/hit-points-state';
import { vitalsSummary } from '../../logic/vitals-summary';
import { bonusDieText } from '../../logic/bonus-dice';
import { CalculatedValue } from '../shared/CalculatedValue';
import { useBonusDice } from '../shared/bonusDiceContext';
import styles from './VitalsBar.module.css';

export interface VitalsBarProps {
  character: Character;
  onOpenHp: () => void;
  onOpenActions: () => void;
  /** Saves a character edit (the Heroic Inspiration chip toggles it off). The chip needs this to be shown. */
  onChange?: (next: Character) => void;
}

/** CSS custom property other sticky elements (the Combat strip) offset themselves by. */
const HEIGHT_VAR = '--vitals-bar-height';

/**
 * The slim vitals bar shown on every player page (UX report P5, P13): Hit Points with Temp HP, Armor
 * Class, a Concentration marker and one dot per spell slot, plus the Quick tools button. It sticks to the top
 * of the page, above Personal details on the Character Overview. The heart button opens the HP sheet.
 * Every figure comes from the logic layer and keeps its breakdown tooltip; the bar measures its own
 * height so anything sticky below it can sit flush against it.
 */
export function VitalsBar({ character, onOpenHp, onOpenActions, onChange }: VitalsBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const { pending: bonusDice } = useBonusDice();
  const summary = useMemo(() => vitalsSummary(character), [character]);
  const ac = characterArmorClassBreakdown(character);
  const currentBreakdown = currentHpBreakdown(character);
  const hasHp = summary.max !== undefined && currentBreakdown !== undefined;

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty(HEIGHT_VAR, `${el.offsetHeight}px`);
    apply();
    if (typeof ResizeObserver === 'undefined') return () => root.style.removeProperty(HEIGHT_VAR);
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty(HEIGHT_VAR);
    };
  }, []);

  return (
    <div ref={barRef} className={styles.bar} role="region" aria-label="Vitals" data-testid="vitals-bar">
      <div className={styles.main}>
        <button
          type="button"
          className={styles.hpButton}
          aria-haspopup="dialog"
          aria-label="Open Hit Points controls"
          onClick={onOpenHp}
        >
          <Heart size={20} aria-hidden="true" />
        </button>
        <span className={styles.stat} data-testid="vitals-hp">
          {hasHp ? (
            <>
              <span className={styles.hp}>
                <CalculatedValue label="Current HP" breakdown={currentBreakdown} />
              </span>
              <span className={styles.slash} aria-hidden="true">
                /
              </span>
              <span className={styles.max}>
                <CalculatedValue label="Max HP" breakdown={characterHitPointMaxBreakdown(character)} />
              </span>
            </>
          ) : (
            <span className={styles.max}>-</span>
          )}
          {summary.temp > 0 && (
            <span className={styles.temp} data-testid="vitals-temp">
              +{summary.temp} temp
            </span>
          )}
        </span>
        <span className={styles.stat} data-testid="vitals-ac">
          <Shield size={18} aria-hidden="true" className={styles.icon} />
          <span className={styles.hp}>
            <CalculatedValue label="Armor Class" breakdown={ac} />
          </span>
        </span>
        {summary.concentrationName && (
          <span className={styles.conc} data-testid="vitals-concentration">
            <Brain size={16} aria-hidden="true" className={styles.concDot} />
            <span className={styles.concName}>Concentrating: {summary.concentrationName}</span>
          </span>
        )}
        {character.heroicInspiration === true && onChange && (
          // PHB 2024 "Heroic Inspiration" (Docs/PlayersHandbook.md L498-501): spend it to reroll a die. Shown only
          // while held; a tap turns it off through the same edit OverviewInspiration makes (manual only).
          <button
            type="button"
            className={styles.inspirationChip}
            aria-pressed
            aria-label="Heroic Inspiration: held. Tap to spend it"
            data-testid="vitals-inspiration"
            onClick={() => onChange({ ...character, heroicInspiration: false })}
          >
            <Sparkles size={16} aria-hidden="true" />
            <span className={styles.inspirationText} aria-hidden="true">
              Inspired
            </span>
          </button>
        )}
        {bonusDice.length > 0 && (
          // Improvement program A2: bonus dice added by hand wait here until the next d20 roll spends them.
          <button
            type="button"
            className={styles.inspirationChip}
            aria-label={`Bonus dice for your next roll: ${bonusDice.map(bonusDieText).join(', ')}. Open Quick tools to change them`}
            data-testid="vitals-bonus-dice"
            onClick={onOpenActions}
          >
            <Plus size={16} aria-hidden="true" />
            <span aria-hidden="true">{bonusDice.map((d) => `1d${d.sides}`).join(' ')}</span>
          </button>
        )}
        <button
          type="button"
          className={styles.actionsButton}
          aria-haspopup="dialog"
          aria-label="Quick tools"
          title="Quick tools"
          onClick={onOpenActions}
        >
          <Wrench size={20} aria-hidden="true" />
          <span className={styles.actionsText} aria-hidden="true">
            Quick tools
          </span>
        </button>
      </div>
      {summary.slots.length > 0 && (
        <div className={styles.slots} role="group" aria-label="Spell slots" data-testid="vitals-slots">
          {summary.slots.map((group) => (
            <CalculatedValue
              key={group.label}
              label={`${group.label} slots left`}
              className={styles.slotGroup}
              breakdown={{
                total: group.remaining,
                components: [
                  { label: 'Max', value: group.max },
                  { label: 'Expended', value: group.remaining - group.max },
                ],
              }}
            >
              <span className={styles.slotLevel} aria-hidden="true">
                {group.label.startsWith('Pact') ? 'P' : group.label.replace('Level ', '')}
              </span>
              {Array.from({ length: group.max }, (_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={i < group.remaining ? styles.dotOn : styles.dotOff}
                />
              ))}
            </CalculatedValue>
          ))}
        </div>
      )}

    </div>
  );
}
