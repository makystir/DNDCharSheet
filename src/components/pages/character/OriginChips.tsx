import type { OriginChip } from '../../../logic/origin-summary';
import { toolChoicesFor } from '../../../logic/creation-guidance';
import {
  resolveBackgroundTooltip,
  resolveFeatTooltip,
  resolveLanguageTooltip,
  resolveSkillTooltip,
  resolveSpellTooltip,
} from '../../../logic/tooltip-content';
import type { TooltipContent } from '../../../logic/tooltip-content';
import type { SkillId } from '../../../types/character';
import { CalculatedValue } from '../../shared/CalculatedValue';
import { MaybeContentTooltip } from '../../shared/ContentTooltip';
import styles from './OriginBlock.module.css';

/** The rules text behind a chip, or null when the catalog has none (the chip is then plain text). */
function contentFor(chip: OriginChip): TooltipContent | null {
  const tip = chip.tip;
  if (!tip) return null;
  switch (tip.kind) {
    case 'language':
      return resolveLanguageTooltip(tip.id);
    case 'feat':
      return resolveFeatTooltip(tip.id);
    case 'spell':
      return resolveSpellTooltip(tip.id);
    case 'skill':
      return resolveSkillTooltip(tip.id as SkillId);
    case 'background':
      return resolveBackgroundTooltip(tip.id);
    case 'tool': {
      const description = tip.category ? toolChoicesFor(tip.category).find((t) => t.name === tip.name)?.description : undefined;
      return description ? { title: tip.name, sections: [{ label: 'What it does', text: description }] } : null;
    }
    default:
      return null;
  }
}

/** One chip per value: a calculated value carries its breakdown, a named thing carries its rules text in a tooltip. */
export function OriginChips({ chips }: { chips: OriginChip[] }) {
  return (
    <ul className={styles.chips}>
      {chips.map((chip, i) => {
        const isAbility = chip.tip?.kind === 'ability';
        const content = isAbility ? null : contentFor(chip);
        const triggerClass = isAbility || content ? `${styles.chipTrigger} ${styles.chipTip}` : styles.chipTrigger;
        return (
          <li key={`${chip.text}-${i}`} className={styles.chip}>
            {chip.tip?.kind === 'ability' ? (
              <CalculatedValue label={chip.tip.label} breakdown={chip.tip.breakdown} className={triggerClass}>
                {chip.text}
              </CalculatedValue>
            ) : (
              <MaybeContentTooltip content={content} className={triggerClass}>
                {chip.text}
              </MaybeContentTooltip>
            )}
          </li>
        );
      })}
    </ul>
  );
}
