import { AlertTriangle } from 'lucide-react';
import type { HouseRules } from '../../types/character';
import { ContentTooltip } from '../shared/ContentTooltip';
import styles from './HouseRuleIndicator.module.css';

/**
 * A compact, READ-ONLY indicator listing the opt-in house rules currently in
 * effect, ported in spirit from PWACharSheet's HouseRuleIndicator. Parity note:
 * the PWA lists WFRP combat variants (ranged SB, min-1-wound, etc.); the D&D
 * sheet has exactly two documented optional/variant rules — rolled HP and
 * variant encumbrance — so this reports those.
 *
 * rules-compliance: this component computes no mechanics. It only reports which
 * optional rules (PHB 2024 "Optional Rule" sidebars — see HouseRules in
 * types/character.ts) diverge from rules-as-written. It renders nothing when
 * both rules are at their default (off).
 */

export interface HouseRuleIndicatorProps {
  houseRules?: HouseRules;
  /**
   * Show only these rules (UX report P23): the Inventory page names variant encumbrance, the Companions
   * page names Sidekicks and Loyalty. Absent = the three rules the Combat and Advancement pages report.
   */
  only?: readonly (keyof HouseRules)[];
  /**
   * One quiet line (Combat page, simplicity pass 2 item 15): the rule names as small chips, each with its
   * full description in a tooltip, so the note can share a row with the jump links.
   */
  compact?: boolean;
}

interface RuleInfo {
  key: keyof HouseRules;
  label: string;
  detail: string;
  /** Shown when the caller does not pass `only`. */
  byDefault: boolean;
}

const RULES: readonly RuleInfo[] = [
  {
    key: 'rolledHp',
    label: 'Rolled HP',
    detail: 'HP gained per level is rolled instead of the fixed value',
    byDefault: true,
  },
  {
    key: 'variantEncumbrance',
    label: 'Variant Encumbrance',
    detail: 'Encumbered / Heavily Encumbered Speed penalties apply',
    byDefault: true,
  },
  {
    key: 'allowIllegalMulticlass',
    label: 'Allow Illegal Multiclass',
    detail: 'Multiclassing is permitted even without the ability-score prerequisite',
    byDefault: true,
  },
  {
    key: 'retraining',
    label: 'Retraining',
    detail: "Skill and subclass swaps are offered on Level Up (Tasha's 2020, 5e 2014 rules)",
    byDefault: true,
  },
  {
    key: 'bastions',
    label: 'Bastions',
    detail: 'Your own Bastion is tracked in Properties on the Inventory tab (DMG 2024 chapter 8)',
    byDefault: true,
  },
  {
    key: 'mergeStartingDuplicates',
    label: 'Remove duplicate gear',
    detail: "The background's copy of an item the class also gives is dropped and its PHB price refunded (not the book rule: the PHB gives both sets)",
    byDefault: false,
  },
  {
    key: 'sellBackStartingEquipment',
    label: 'Sell back starting gear',
    detail: 'Starting class and background gear can be sold back for its PHB price and the gold spent in the Equipment step shop',
    byDefault: false,
  },
  {
    key: 'sidekicks',
    label: 'Sidekicks',
    detail: "Tasha's Cauldron of Everything (2020, 5e 2014 rules) sidekicks are enabled",
    byDefault: false,
  },
  {
    key: 'loyalty',
    label: 'Loyalty',
    detail: 'Hirelings and NPC party members track a Loyalty Score (DMG 2024 optional rule)',
    byDefault: false,
  },
];

function collectActiveRules(hr: HouseRules | undefined, only?: readonly (keyof HouseRules)[]): RuleInfo[] {
  return RULES.filter((r) => (only ? only.includes(r.key) : r.byDefault) && Boolean(hr?.[r.key]));
}

export function HouseRuleIndicator({ houseRules, only, compact = false }: HouseRuleIndicatorProps) {
  const activeRules = collectActiveRules(houseRules, only);
  if (activeRules.length === 0) return null;
  if (compact) {
    return (
      <div className={styles.compact} role="note" aria-label="Optional rules on">
        <AlertTriangle size={14} className={styles.icon} aria-hidden="true" />
        <span className={styles.title}>Optional rules on</span>
        {activeRules.map((rule) => (
          <ContentTooltip
            key={rule.label}
            className={styles.chip}
            content={{ title: rule.label, sections: [{ label: 'What it changes', text: rule.detail }] }}
          >
            {rule.label}
          </ContentTooltip>
        ))}
      </div>
    );
  }
  return (
    <div className={styles.indicator} role="note" aria-label="Optional rules on">
      <div className={styles.header}>
        <AlertTriangle size={16} className={styles.icon} aria-hidden="true" />
        <span className={styles.title}>Optional rules on</span>
      </div>
      <ul className={styles.list}>
        {activeRules.map((rule) => (
          <li key={rule.label} className={styles.item}>
            <span className={styles.ruleName}>{rule.label}</span>
            <span className={styles.ruleDetail}>{rule.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
