import { ClipboardList } from 'lucide-react';
import type { Character } from '../../../types/character';
import { getClass } from '../../../data/classes';
import { characterCompleteness } from '../../../logic/completeness';
import type { CompletenessItem } from '../../../logic/completeness';
import { allClasses } from '../../../logic/classes';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { fixLink } from '../fix-link';
import { OverviewLinkAnchor } from './OverviewShared';
import styles from './OverviewSetup.module.css';

export interface OverviewSetupProps {
  character: Character;
}

/**
 * The areas the card lists: every area of the model, so a subclass, a feat slot, an earned level, unrecorded
 * rolled Hit Points and an equipment gap are rows too (G-10). Info notes are never rows.
 */
const CARD_AREAS: ReadonlySet<CompletenessItem['area']> = new Set(['origin', 'class', 'proficiency', 'spells', 'level', 'equipment']);

/** The `data-testid` of a row, kept stable for the tests that read the card. */
function rowTestId(item: CompletenessItem): string {
  const [kind, second] = item.id.split(':');
  switch (kind) {
    case 'class-skills':
      return 'overview-setup-class-skills';
    case 'spells':
      return `overview-setup-${second}`;
    case 'choice':
      return `overview-setup-choice-${item.id.slice('choice:'.length)}`;
    case 'fighting-style':
      return `overview-setup-fighting-style-${item.id.slice('fighting-style:'.length)}`;
    case 'feature-languages':
      return 'overview-setup-languages';
    case 'mastery':
      return 'overview-setup-weapon-mastery';
    default:
      return `overview-setup-${item.id}`;
  }
}

/** The right-hand count: "have of need", or a word for items that have no count. */
function countText(item: CompletenessItem): string {
  if (item.id === 'primal-companion') return 'not added';
  if (item.id === 'illegal-spells') return `${item.need ?? 0} to remove`;
  if (item.need !== undefined) return `${item.have ?? 0} of ${item.need}`;
  if (item.id.startsWith('level-up:')) return 'not applied';
  if (item.id.startsWith('hp-unrecorded:')) return 'not recorded';
  return 'not chosen';
}

/** The row label: sentence case, with the class named when the character has more than one. */
function rowLabel(item: CompletenessItem, multi: boolean): string {
  let label = item.label;
  if (item.id.startsWith('class-skills:') && multi) {
    const name = getClass(item.classId)?.name;
    if (name) label = `${name} class skills`;
  }
  if (item.id.startsWith('fighting-style:')) {
    // The Champion's second style is the only subclass feature that grants one (PHB 2024 Champion, level 7).
    const name = getClass(item.classId)?.name ?? '';
    label = `${name} Fighting Style${item.id.endsWith(':subclass') ? ' (Additional Fighting Style)' : ''}`;
  }
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * "Finish setting up" checklist for the Overview. Renders nothing at all when
 * every starting choice is made. Read-only: it never changes the character; each
 * row links to the page where the choice is made.
 *
 * The rows come from the completeness model (logic/completeness.ts), the same list
 * the Level Up badge, the wizard's Review and the Assistant read, so they always agree.
 * An origin item that cannot be fixed on the sheet yet (creation languages, the
 * background tool) is not listed, since the card would show a row with no way to fix it.
 */
export function OverviewSetup({ character }: OverviewSetupProps) {
  const multi = allClasses(character).length >= 2;
  const rows = characterCompleteness(character).filter(
    (item) =>
      item.severity !== 'info' && CARD_AREAS.has(item.area) && (item.area !== 'origin' || item.sheetEditable),
  );
  if (rows.length === 0) return null;
  return (
    <Card>
      <SectionHeader icon={ClipboardList} title="Finish setting up" />
      <p className={styles.intro}>
        A few choices are still open. These are reminders, not blockers: finish them any time — this card disappears when you&apos;re
        done.
      </p>
      <ul className={styles.list} aria-label="Open choices">
        {rows.map((item) => {
          const link = fixLink(item.fix);
          return (
            <li key={item.id} className={styles.row} data-testid={rowTestId(item)}>
              <span className={styles.label}>{rowLabel(item, multi)}</span>
              <span className={styles.count}>{countText(item)}</span>
              <OverviewLinkAnchor href={link.href} text={link.text} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
