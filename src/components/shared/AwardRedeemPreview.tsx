import type { Character } from '../../types/character';
import type { DmPartyMember } from '../../types/dm';
import { CalculatedValue } from './CalculatedValue';
import { characterXp, levelingMode, xpForLevel } from '../../logic/advancement';
import { clampLevel } from '../../logic/abilities';
import { lifeStatus } from '../../logic/hit-points-state';
import { appliedAwardIds, awardBlocker, isBlockedOutcome, MAX_AWARD_XP, previewAward, type AwardPayload } from '../../logic/dm-awards';
import { OUTCOME_TEXT } from '../../logic/redeem-code';
import styles from './RedeemCodeBox.module.css';

const n = (v: number) => v.toLocaleString();

/** Notes shown above the preview, in reading order. */
function previewNotes(character: Character, award: AwardPayload, newXp: number): string[] {
  const notes: string[] = [];
  const level = clampLevel(character.level);
  if (award.kind === 'xp') {
    notes.push('Leveling up is still done on the Advancement page.');
    if (levelingMode(character) === 'xp' && characterXp(character) < xpForLevel(level)) {
      notes.push(
        `Your recorded XP (${n(characterXp(character))}) is below the level ${level} threshold (${n(xpForLevel(level))}). Enter your current XP on the Advancement page first.`,
      );
    }
    if (newXp > MAX_AWARD_XP) {
      notes.push(
        `XP above ${n(MAX_AWARD_XP)} stays on the sheet, does not raise your level past 20, and counts toward the optional bonus-feat rule.`,
      );
    }
  } else {
    if (level >= award.amount) return notes;
    notes.push('Applying this raises your level one level at a time, the same way a normal level-up does.');
    if (levelingMode(character) === 'xp') {
      notes.push('Your XP is unchanged; later level-ups still need the XP threshold.');
      if (characterXp(character) < xpForLevel(award.amount)) {
        notes.push(
          `Your recorded XP (${n(characterXp(character))}) is below the level ${award.amount} threshold (${n(xpForLevel(award.amount))}).`,
        );
      }
    }
    if (lifeStatus(character) === 'dead') {
      notes.push('Your character is dead: the level changes, but they stay dead at 0 HP.');
    } else {
      notes.push(
        'Each new level records the fixed HP value, and your current HP rises with your maximum. Subclass, Ability Score Improvement or feat, and spell choices for the new levels are still yours to make: see Progression on this page.',
      );
    }
  }
  return notes;
}

export interface AwardRedeemPreviewProps {
  character: Character;
  award: AwardPayload;
  onApply: () => void;
  onCancel: () => void;
}

/** The preview of a checked award code (XP or level) with Apply and Cancel. Shows the numbers even when applying is blocked. */
export function AwardRedeemPreview({ character, award, onApply, onCancel }: AwardRedeemPreviewProps) {
  const me: DmPartyMember = { id: 'me', name: character.name || 'You', source: 'imported', character, addedAt: 0, updatedAt: 0 };
  const preview = previewAward(me, award);
  const already = appliedAwardIds(character).includes(award.id);
  const blocker = already ? null : awardBlocker(character, award);
  const blocked = isBlockedOutcome(blocker) ? blocker : null;
  const disabled = already || blocked !== null;
  return (
    <div className={styles.preview} data-testid="award-preview">
      <p>
        <strong>{award.label || 'DM award'}</strong>:{' '}
        {award.kind === 'xp' ? `${n(award.amount)} XP` : `reach level ${award.amount}`}
      </p>
      {already && <p role="status">{OUTCOME_TEXT['already-applied']}</p>}
      {blocked && <p role="alert">{OUTCOME_TEXT[blocked]}</p>}
      {!already && (
        <>
          {!blocked && (
            <ul>
              {previewNotes(character, award, preview.newXp?.total ?? 0).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          <p>
            Current level {preview.currentLevel},{' '}
            {preview.xpTracked ? <>current XP {n(preview.currentXp?.total ?? 0)}.</> : 'XP not tracked on this sheet.'}
          </p>
          {preview.newXp && (
            <p>
              New XP:{' '}
              <CalculatedValue label="New XP" breakdown={preview.newXp}>
                {n(preview.newXp.total)}
              </CalculatedValue>
            </p>
          )}
          {preview.reachableLevel && (
            <p>
              Level you can reach:{' '}
              <CalculatedValue label="Level you can reach" breakdown={preview.reachableLevel}>
                {preview.reachableLevel.total}
              </CalculatedValue>
            </p>
          )}
          {preview.unchanged && <p>Your level is already at or above this level, so nothing will change.</p>}
        </>
      )}
      <div className={styles.previewActions}>
        <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={onApply} disabled={disabled} aria-disabled={disabled}>
          Apply
        </button>
        <button type="button" className={styles.btn} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
