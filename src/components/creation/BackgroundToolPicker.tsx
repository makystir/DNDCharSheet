import type { BackgroundData } from '../../data/backgrounds';
import { toolChoicesFor } from '../../logic/creation-guidance';
import { alreadyGrantedText, grantedReason } from '../../logic/proficiency-granted';
import styles from './CreationWizard.module.css';

export interface BackgroundToolPickerProps {
  background: BackgroundData;
  /** The chosen tool name, or '' when none is chosen. */
  value: string;
  onChange: (tool: string) => void;
  /** The select's element id (the wizard and the sheet each use their own). */
  id: string;
  /** Tools another source already grants (lowercase name to the source in words); each is disabled with the reason. */
  unavailable?: Readonly<Record<string, string>>;
}

/**
 * The background's tool proficiency: a select of the tools in the background's category
 * (PHB 2024 "Backgrounds": Artisan, Entertainer, Guard, Noble and Soldier give a tool of
 * the player's choice), or the fixed tool's name for every other background. Shared by the
 * wizard's Background step and the sheet's Personal Details.
 */
export function BackgroundToolPicker({ background, value, onChange, id, unavailable = {} }: BackgroundToolPickerProps) {
  return (
    <>
      <label className={styles.fieldLabel} htmlFor={id}>
        Tool Proficiency: {background.tool.label}
      </label>
      {background.tool.category ? (
        <>
          <select
            id={id}
            className={styles.select}
            value={value}
            aria-label="Tool proficiency choice"
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">— Choose a tool —</option>
            {toolChoicesFor(background.tool.category).map((tool) => {
              const heldBy = tool.name === value ? undefined : grantedReason(unavailable, tool.name);
              return (
                <option key={tool.name} value={tool.name} disabled={heldBy !== undefined}>
                  {tool.name}
                  {heldBy !== undefined ? ` (${alreadyGrantedText(heldBy)})` : ''}
                </option>
              );
            })}
          </select>
          {(() => {
            const chosenTool = toolChoicesFor(background.tool.category).find((x) => x.name === value);
            return chosenTool?.description ? (
              <p className={styles.hint} data-testid="wiz-tool-description">
                {chosenTool.description}
              </p>
            ) : (
              <p className={styles.hint}>
                You&apos;re proficient with the kind you pick, so you add your Proficiency Bonus when you use it.
              </p>
            );
          })()}
        </>
      ) : (
        <p className={styles.hint}>{background.tool.label}</p>
      )}
    </>
  );
}
