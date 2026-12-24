import type { Character } from '../../types/character';
import { formatSigned } from '../../logic/breakdown';
import type { Breakdown } from '../../logic/breakdown';
import { exhaustionLevelOf, withExhaustion } from '../../logic/conditions';
import { criticalRange, withCriticalNote } from '../../logic/attack-rolls';
import { beastAttackProfiles, setWildShapeForm, wildShapeAc, wildShapeState, wildShapeTempHp } from '../../logic/wild-shape';
import type { BeastRecord } from '../../data/beasts';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { AttackRollControls } from './AttackRollControls';
import styles from './WeaponCards.module.css';

export interface WildShapeRowsProps {
  character: Character;
  onChange?: (next: Character) => void;
  /** Class name of a row, so the rows match the list or card layout of the Attacks card. */
  rowClassName: string;
}

const speedsText = (beast: BeastRecord): string =>
  [
    `${beast.speeds.walk} ft.`,
    ...(['burrow', 'climb', 'fly', 'swim'] as const).flatMap((k) => (beast.speeds[k] === undefined ? [] : [`${k[0].toUpperCase()}${k.slice(1)} ${beast.speeds[k]} ft.`])),
  ].join(', ');

const damageText = (dice: string, flat: number) => (/^\d+$/.test(dice) ? dice : `${dice}${flat !== 0 ? formatSigned(flat) : ''}`);

/**
 * Wild Shape Beast form rows for the Attacks card (audit decision A5). Shown only for a Druid while the Wild Shape
 * timer runs. Every number is the Monster Manual stat block's own, as the PHB says (logic/wild-shape.ts).
 */
export function WildShapeRows({ character, onChange, rowClassName }: WildShapeRowsProps) {
  const state = wildShapeState(character);
  if (!state || !state.active) return null;
  const form = state.form;
  const picker = (
    <label className={styles.formPicker}>
      <span className={styles.statLabel}>Beast form</span>
      <select
        className={styles.formSelect}
        aria-label="Beast form"
        value={form?.id ?? ''}
        disabled={!onChange}
        onChange={(e) => onChange?.(setWildShapeForm(character, e.target.value === '' ? undefined : e.target.value))}
      >
        <option value="">Choose a form</option>
        {state.eligible.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} (CR {b.cr})
          </option>
        ))}
      </select>
    </label>
  );
  const limits = (
    <CalculatedValue label="Highest challenge rating allowed" breakdown={state.maxCr} className={styles.valueBtn} />
  );
  if (!form) {
    return (
      <li key="wild-shape-form" className={rowClassName} data-testid="wild-shape-todo">
        <span className={styles.name}>Wild Shape</span>
        <div className={styles.statsLine}>
          {picker}
          <span className={styles.stat}>
            <span className={styles.statLabel}>Highest CR</span>
            {limits}
          </span>
        </div>
        <p className={styles.note}>To do: choose the Beast form you took. Its attacks then show here.</p>
      </li>
    );
  }
  const ac = wildShapeAc(character, state, form);
  const tempHp = wildShapeTempHp(state);
  const exhaustion = exhaustionLevelOf(character);
  const crit = criticalRange(character);
  const profiles = beastAttackProfiles(form);
  const abilityText = `Str ${form.str}, Dex ${form.dex}, Con ${form.con}`;
  const sourceTip = {
    title: form.name,
    sections: [
      { label: 'Stat block', text: `${form.size} Beast, Challenge Rating ${form.cr}. Printed Hit Points ${form.hp.average} (${form.hp.dice}) are not used: you keep your own Hit Points.` },
      { label: 'Abilities', text: `${abilityText}. You keep your own Intelligence, Wisdom and Charisma.` },
      ...(form.features ?? []).map((f) => ({ label: 'Trait', text: f })),
      { label: 'Source', text: `Monster Manual 2024, Appendix A: Animals, p. ${form.page}` },
    ],
  };
  const lunar = state.moon && state.druidLevel >= 6;
  return (
    <>
      <li key="wild-shape-form" className={rowClassName} data-testid="wild-shape-form">
        <span className={styles.name}>
          Wild Shape:{' '}
          <ContentTooltip content={sourceTip} ariaLabel={`About the ${form.name} stat block`}>
            {form.name}
          </ContentTooltip>
        </span>
        <div className={styles.statsLine}>
          {picker}
          <span className={styles.stat}>
            <span className={styles.statLabel}>AC</span>
            <CalculatedValue label="Armor Class in the form" breakdown={ac} className={styles.valueBtn} />
          </span>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Temp HP</span>
            <CalculatedValue label="Temporary Hit Points from assuming the form" breakdown={tempHp} className={styles.valueBtn} />
          </span>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Speed</span>
            {speedsText(form)}
          </span>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Highest CR</span>
            {limits}
          </span>
        </div>
        {form.multiattack && <span className={styles.note}>Multiattack: {form.multiattack}</span>}
        {lunar && <span className={styles.note}>Lunar Radiance: each hit can deal Radiant damage instead of its normal type.</span>}
      </li>
      {profiles.map((p) => {
        const attack: Breakdown = withCriticalNote(withExhaustion(p.attack, exhaustion), crit);
        return (
          <li key={p.id} className={rowClassName} data-testid={`beast-attack-${p.id}`}>
            <span className={styles.name}>{p.name}</span>
            <div className={styles.statsLine}>
              <span className={styles.stat}>
                <span className={styles.statLabel}>Attack</span>
                <CalculatedValue label={`${p.name} attack bonus`} breakdown={attack} className={styles.valueBtn}>
                  {formatSigned(attack.total)}
                </CalculatedValue>
              </span>
              <span className={styles.stat}>
                <span className={styles.statLabel}>Damage</span>
                <CalculatedValue label={`${p.name} damage`} breakdown={p.damage.breakdown} className={styles.valueBtn}>
                  {damageText(p.damage.dice, p.damage.flat)} {p.damage.damageType}
                </CalculatedValue>
              </span>
              <span className={styles.stat}>
                <span className={styles.statLabel}>Reach</span>
                {p.reach} ft.
              </span>
              <AttackRollControls
                character={character}
                name={p.name}
                attackModifiers={p.attack.components}
                damage={p.damage}
                riderContext={{ attack: 'beast' }}
                onCharacterChange={onChange}
              />
            </div>
            {p.note && <span className={styles.note}>{p.note}</span>}
          </li>
        );
      })}
    </>
  );
}
