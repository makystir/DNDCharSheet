import { useId, useMemo, useState } from 'react';
import { StatBlockView } from '../companions/StatBlockView';
import { summonSpiritForSpell } from '../../data/summon-spirits';
import { resolveSummonSpirit, summonBaseLevel, summonSpellLevels, summonStatBlockModel } from '../../logic/summon-spirits';
import type { Breakdown } from '../../logic/breakdown';
import styles from './SummonSpiritPanel.module.css';

export interface SummonSpiritPanelProps {
  spellId: string;
  /** The caster's spell attack modifier with its breakdown (attack bonuses equal it). */
  spellAttack?: Breakdown;
  /** The caster's spell save DC with its breakdown. */
  spellSaveDc?: Breakdown;
}

/**
 * The stat block a Summon spell uses (PHB 2024 pp.279, 322-328), scaled to the spell slot
 * level and the form chosen when casting. Renders nothing for a spell without a block.
 */
export function SummonSpiritPanel({ spellId, spellAttack, spellSaveDc }: SummonSpiritPanelProps) {
  const block = summonSpiritForSpell(spellId);
  const levelId = useId();
  const variantId = useId();
  const [level, setLevel] = useState<number | null>(null);
  const [variant, setVariant] = useState<string | null>(null);
  const model = useMemo(() => {
    if (!block) return null;
    const resolved = resolveSummonSpirit({
      blockId: block.id,
      variantId: variant ?? block.variants[0]!.id,
      spellLevel: level ?? summonBaseLevel(block),
      spellAttack,
      spellSaveDc,
    });
    return summonStatBlockModel(resolved);
  }, [block, level, variant, spellAttack, spellSaveDc]);
  if (!block || !model) return null;
  const levels = summonSpellLevels(block);
  return (
    <div className={styles.panel} data-testid={`summon-block-${spellId}`}>
      <div className={styles.controls}>
        <label className={styles.field} htmlFor={levelId}>
          Spell slot level
          <select id={levelId} className={styles.control} value={level ?? levels[0]} onChange={(e) => setLevel(Number(e.target.value))}>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field} htmlFor={variantId}>
          {block.variantLabel}
          <select
            id={variantId}
            className={styles.control}
            value={variant ?? block.variants[0]!.id}
            onChange={(e) => setVariant(e.target.value)}
          >
            {block.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <StatBlockView model={model} />
      {!spellAttack && (
        <p className={styles.note}>Attack bonuses equal your spell attack modifier and save DCs equal your spell save DC. Add a spellcasting class to see the numbers.</p>
      )}
    </div>
  );
}
