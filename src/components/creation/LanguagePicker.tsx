import { useState } from 'react';
import { CREATION_LANGUAGE_CHOICES, LANGUAGES, creationLanguagesPicked, rollStandardLanguage } from '../../logic/languages';
import { createDefaultRng } from '../../logic/random';
import { resolveLanguageTooltip } from '../../logic/tooltip-content';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { formatLanguage } from '../pages/sheet-helpers';
import styles from './CreationWizard.module.css';

export interface LanguagePickerProps {
  /** The creation languages chosen so far (Common is implicit and never listed). */
  chosen: readonly string[];
  onChange: (next: string[]) => void;
  /** Every language the character knows now, Common first (for the "Known" line). */
  known: readonly string[];
  /** Languages spoken by the species' folk that are on the Standard Languages table. */
  suggestions: readonly string[];
  /** The species name for the suggestion line, when one is chosen. */
  speciesName?: string;
  /**
   * Languages another source already grants (lowercase id to the source in words, e.g. a class feature pick).
   * Common is always in it. A listed language is disabled with the reason; a ticked one can still be unticked.
   */
  unavailable?: Readonly<Record<string, string>>;
}

/**
 * The creation-language picker shared by the wizard's Species step and the sheet's
 * Personal Details. PHB 2024 "Choose Languages" (L1627): Common plus exactly two
 * languages rolled or chosen from the Standard Languages table. The cap is enforced
 * here (unchecked boxes are disabled at the cap and a toggle never adds beyond it).
 */
export function LanguagePicker({ chosen, onChange, known, suggestions, speciesName, unavailable = {} }: LanguagePickerProps) {
  // FLOW-06: roll a language on the PHB Standard Languages d12 table (logic/languages.ts).
  const [languageRoll, setLanguageRoll] = useState<{ roll: number; language: string } | null>(null);
  const atCap = chosen.length >= CREATION_LANGUAGE_CHOICES;
  const rollLanguage = () => {
    const result = rollStandardLanguage(createDefaultRng(), [...chosen, ...Object.keys(unavailable)]);
    if (!result || atCap) return;
    setLanguageRoll(result);
    onChange([...chosen, result.language]);
  };
  const toggleLanguage = (lang: string) => {
    if (chosen.includes(lang)) onChange(chosen.filter((l) => l !== lang));
    else if (!atCap) onChange([...chosen, lang]);
  };

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.fieldLabel}>Languages (Common + choose {CREATION_LANGUAGE_CHOICES})</legend>
      <p className={styles.hint}>
        Known: {known.map(formatLanguage).join(', ')}
        {' — '}
        {creationLanguagesPicked(chosen)} of {CREATION_LANGUAGE_CHOICES} chosen
      </p>
      {suggestions.length > 0 && (
        <p className={styles.hint} role="note" data-testid="wiz-language-suggestion">
          Spoken by {speciesName ?? 'your'} folk: {suggestions.map(formatLanguage).join(', ')}. A natural pick if your
          character grew up among them.
        </p>
      )}
      <p className={styles.hint}>Hover or tap a language to see who speaks it.</p>
      <button type="button" className={styles.rollBtn} disabled={atCap} onClick={rollLanguage}>
        Roll a language (d12)
      </button>
      {languageRoll && (
        <p className={styles.hint} data-testid="wiz-language-roll" aria-live="polite">
          Rolled {languageRoll.roll} on the d12 Standard Languages table: {formatLanguage(languageRoll.language)}.
        </p>
      )}
      <div className={styles.langGrid}>
        {LANGUAGES.map((lang) => {
          const selected = chosen.includes(lang);
          const heldBy = selected ? undefined : unavailable[lang];
          // Once the cap is reached, the remaining options are disabled so the player cannot pick a third.
          return (
            <label key={lang} className={styles.checkRow}>
              <input
                type="checkbox"
                checked={selected}
                disabled={(!selected && atCap) || heldBy !== undefined}
                aria-label={formatLanguage(lang)}
                onChange={() => toggleLanguage(lang)}
              />
              <MaybeContentTooltip content={resolveLanguageTooltip(lang)} ariaLabel={`About ${formatLanguage(lang)}`}>
                {formatLanguage(lang)}
              </MaybeContentTooltip>
              {heldBy !== undefined && <span className={styles.hint}> (already granted by {heldBy})</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
