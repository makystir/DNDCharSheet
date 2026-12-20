import type { ReactNode } from 'react';
import { Crown, Dices, Download, Printer, Settings as SettingsIcon, SlidersHorizontal, Smartphone, UserRound, type LucideIcon } from 'lucide-react';
import type { Character } from '../../types/character';
import { useDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { TEXT_SIZES, useTextSize, type TextSize } from '../../hooks/useTextSize';

const TEXT_SIZE_LABELS: Record<TextSize, string> = { normal: 'Normal', large: 'Large', larger: 'Larger' };
import { useRollingHouseRules } from '../../hooks/useRollingHouseRules';
import { ROLLING_HOUSE_RULES, ROLLING_HOUSE_RULE_IDS } from '../../logic/house-rule-rolling';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { InstallPromptControl } from '../shared/InstallPromptControl';
import { DataBackupCard } from '../settings/DataBackupCard';
import { ShareLinkCard } from '../settings/ShareLinkCard';
import { TransferLinkCard } from '../settings/TransferLinkCard';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { resolveCompanionHouseRuleTooltip } from '../../logic/tooltip-content';
import { loyaltyEnabled, setCompanionHouseRule, sidekicksEnabled } from '../../logic/companions-actions';
import type { ImportPayload } from '../../storage/import-service';
import styles from './SettingsPage.module.css';

export interface SettingsPageProps {
  theme: 'dark' | 'light';
  onThemeToggle: () => void;
  character: Character;
  onChange: (next: Character) => void;
  /**
   * Adopt an imported character as a NEW character (manager mints a fresh id +
   * makes it active). Threaded from App, where `useCharacterManager` lives, so
   * the Export/Import card can add an imported character without the page
   * reaching into the manager directly (matches App's prop-drilling style).
   */
  onImport: (payloads: ImportPayload[]) => Promise<Character[]>;
  /** Switch to a character the user just imported (import itself never switches). */
  onOpenCharacter?: (id: string) => void;
  /**
   * Refresh the manager's roster + active character after a restore (B3). The
   * auto-backup card restores characters as NEW records (adopt-as-new, never
   * overwrite) via the snapshot service; this lets the shell pick up the new
   * list without a reload.
   */
  onRestored: () => void;
  /** Whether Dungeon Master mode is on, and how to turn it on. */
  dmMode?: boolean;
  onDmModeChange?: (on: boolean) => void;
}

/**
 * The Settings tab: the theme toggle (migrated from the former top-bar button)
 * plus the House Rules card, which now hosts the variant-encumbrance toggle
 * (A3). Theme state remains owned by App; the house-rule flag lives on the
 * character and is updated via onChange (same pattern as CombatPage's rolledHp
 * toggle).
 */
export function SettingsPage({
  theme,
  onThemeToggle,
  character,
  onChange,
  onImport,
  onOpenCharacter,
  onRestored,
  dmMode = false,
  onDmModeChange,
}: SettingsPageProps) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  // App-wide dice-entry preference (localStorage), not a character house rule.
  const { mode: diceMode, setMode: setDiceMode } = useDiceEntryMode();
  const { size: textSize, setSize: setTextSize } = useTextSize();
  // App-wide optional ability-score rolling methods (offered in the creation wizard).
  const { enabled: rollingRules, setEnabled: setRollingRule } = useRollingHouseRules();

  // PWA install affordance: only surface the "Install" card when the browser
  // signals the app is installable (and not already installed), so Settings
  // never shows a dead control. This is the SINGLE useInstallPrompt instance for
  // the Settings surface; the values are passed down to InstallPromptControl so
  // it does not register a second set of beforeinstallprompt/appinstalled
  // listeners for the same control.
  const { canInstall, promptInstall } = useInstallPrompt();

  const variantEncumbrance = character.houseRules?.variantEncumbrance ?? false;
  const setVariantEncumbrance = (on: boolean) =>
    onChange({
      ...character,
      houseRules: { ...character.houseRules, variantEncumbrance: on },
    });

  const allowIllegalMulticlass = character.houseRules?.allowIllegalMulticlass ?? false;
  const setAllowIllegalMulticlass = (on: boolean) =>
    onChange({
      ...character,
      houseRules: { ...character.houseRules, allowIllegalMulticlass: on },
    });
  const bonusFeatsAfter20 = character.houseRules?.bonusFeatsAfter20 ?? false;
  const setBonusFeatsAfter20 = (on: boolean) =>
    onChange({
      ...character,
      houseRules: { ...character.houseRules, bonusFeatsAfter20: on },
    });
  const retraining = character.houseRules?.retraining ?? false;
  const setRetraining = (on: boolean) =>
    onChange({
      ...character,
      houseRules: { ...character.houseRules, retraining: on },
    });
  // On unless explicitly off (see HouseRules.replacementProficiency).
  const replacementProficiency = character.houseRules?.replacementProficiency !== false;
  const setReplacementProficiency = (on: boolean) =>
    onChange({
      ...character,
      houseRules: { ...character.houseRules, replacementProficiency: on },
    });
  const bastions = character.houseRules?.bastions ?? false;
  const setBastions = (on: boolean) =>
    onChange({
      ...character,
      houseRules: { ...character.houseRules, bastions: on },
    });
  const sidekicks = sidekicksEnabled(character);
  const loyalty = loyaltyEnabled(character);
  return (
    <div className={styles.page}>
      <SettingsGroup id="settings-this-character" icon={UserRound} title="This character" hint={`Rules and data that belong to ${character.name || 'the current character'}.`}>
      <Card>
        <SectionHeader icon={SlidersHorizontal} title="House Rules" />
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Variant Encumbrance</span>
            <span className={styles.settingHint}>
              Enables the Encumbered (Str × 5) / Heavily Encumbered (Str × 10)
              speed-penalty bands. NOT a 2024 rule — this is an opt-in 2014-era
              variant; off by default (rules-as-written is a binary over/under
              capacity check).
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={variantEncumbrance}
              aria-label="Enable variant encumbrance (house rule)"
              onChange={(e) => setVariantEncumbrance(e.target.checked)}
            />
            <span>{variantEncumbrance ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Allow Illegal Multiclass</span>
            <span className={styles.settingHint}>
              Permits taking a level in a new class even when you do not meet the
              ability-score prerequisite (13+ in each class's primary ability),
              with a warning. NOT a 2024 rule — this is an opt-in house rule; off
              by default (rules-as-written enforces the prerequisite). Never
              overrides the rule against multiclassing into a class you already
              have.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={allowIllegalMulticlass}
              aria-label="Allow illegal multiclass (house rule)"
              onChange={(e) => setAllowIllegalMulticlass(e.target.checked)}
            />
            <span>{allowIllegalMulticlass ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Bonus Feats at Level 20</span>
            <span className={styles.settingHint}>
              A level 20 character in XP mode gains one feat for every 30,000 XP
              above 355,000 XP (PHB 2024 "Bonus Feats at Level 20" sidebar). An
              optional DM approach, not a default rule; off by default. Slots
              appear under Feats on the Level Up tab.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={bonusFeatsAfter20}
              aria-label="Bonus feats after level 20 (house rule)"
              onChange={(e) => setBonusFeatsAfter20(e.target.checked)}
            />
            <span>{bonusFeatsAfter20 ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>
              <MaybeContentTooltip content={resolveCompanionHouseRuleTooltip('sidekicks')}>
                Sidekicks (Tasha's 2020, 5e / 2014 rules)
              </MaybeContentTooltip>
            </span>
            <span className={styles.settingHint}>
              Adds sidekicks to the Companions page's People tab: a creature with a
              challenge rating of 1/2 or lower gains an Expert, Spellcaster or
              Warrior class. Optional rules from Tasha's Cauldron of Everything
              (Sidekicks, in the Dungeon Master's Tools chapter), a 2014-edition
              book, not part of the 2024 rules; off by default.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={sidekicks}
              aria-label="Sidekicks (house rule)"
              onChange={(e) => onChange(setCompanionHouseRule(character, 'sidekicks', e.target.checked))}
            />
            <span>{sidekicks ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>
              <MaybeContentTooltip content={resolveCompanionHouseRuleTooltip('loyalty')}>
                Loyalty (DMG 2024)
              </MaybeContentTooltip>
            </span>
            <span className={styles.settingHint}>
              Tracks a Loyalty Score (0 to 20) for hirelings and NPC party
              members on the Companions page (Dungeon Master's Guide 2024,
              "Loyalty"). An optional rule; off by default.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={loyalty}
              aria-label="Loyalty (house rule)"
              onChange={(e) => onChange(setCompanionHouseRule(character, 'loyalty', e.target.checked))}
            />
            <span>{loyalty ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Retraining (Tasha's 2020, 5e / 2014 rules)</span>
            <span className={styles.settingHint}>
              Adds a Retraining card to the Level Up tab: swap a class skill, or swap a subclass with its training
              days and gold cost. Optional rules from Tasha's Cauldron of Everything ("Changing a Skill" and
              "Changing Your Subclass"), a 2014-edition book, not part of the 2024 rules; both changes need your
              DM's approval. Off by default.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={retraining}
              aria-label="Retraining (house rule)"
              onChange={(e) => setRetraining(e.target.checked)}
            />
            <span>{retraining ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Replacement proficiency when a list is exhausted</span>
            <span className={styles.settingHint}>
              When a pick's own list (for example your class skill list) has fewer unused entries than you must pick,
              because other sources already gave you them, the remaining picks may be any skill, tool or language of
              the same kind you do not have yet, labelled as a replacement. Spell picks stay on their own list. When
              off, the requirement is lowered instead. The 2014 PHB had this rule; the 2024 PHB is silent. On by
              default.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={replacementProficiency}
              aria-label="Replacement proficiency when a list is exhausted (house rule)"
              onChange={(e) => setReplacementProficiency(e.target.checked)}
            />
            <span>{replacementProficiency ? 'On' : 'Off'}</span>
          </label>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Bastions (DMG 2024 chapter 8)</span>
            <span className={styles.settingHint}>
              Adds a Properties card to the Inventory tab for your own Bastion: facilities, Bastion Defenders, orders, the
              Bastion turn counter and the events log. An optional rule from the Dungeon Master's Guide; the same rules
              the DM's Bastions page uses. Off by default.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={bastions}
              aria-label="Bastions (house rule)"
              onChange={(e) => setBastions(e.target.checked)}
            />
            <span>{bastions ? 'On' : 'Off'}</span>
          </label>
        </div>
      </Card>

      <Card>
        <SectionHeader icon={Dices} title="Ability Score Rolling (House Rules)" />
        {ROLLING_HOUSE_RULE_IDS.map((id) => {
          const rule = ROLLING_HOUSE_RULES[id];
          const on = rollingRules.includes(id);
          return (
            <div key={id} className={styles.settingRow}>
              <span className={styles.settingLabel}>
                <span className={styles.settingName}>{rule.name}</span>
                <span className={styles.settingHint}>
                  {rule.description} {rule.range} NOT a 2024 rule: an opt-in house rule for this device, off by
                  default. When on, it is offered as a rolling method in the character creation wizard.
                </span>
              </span>
              <label className={styles.toggleControl}>
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={`Enable ${rule.name} (house rule)`}
                  onChange={(e) => setRollingRule(id, e.target.checked)}
                />
                <span>{on ? 'On' : 'Off'}</span>
              </label>
            </div>
          );
        })}
      </Card>

      <ShareLinkCard character={character} />
      <TransferLinkCard character={character} />

      <Card>
        <SectionHeader icon={Printer} title="Print" />
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Print character sheet</span>
            <span className={styles.settingHint}>
              Opens your browser's print dialog with a clean, read-only one-page
              sheet (abilities, skills, saves, attacks, spells if a caster,
              inventory, and features). Save as PDF or print to paper.
            </span>
          </span>
          <button
            type="button"
            className={styles.themeToggle}
            onClick={() => window.print()}
            aria-label="Print character sheet"
          >
            Print
          </button>
        </div>
      </Card>

      <DataBackupCard character={character} onImport={onImport} onOpenCharacter={onOpenCharacter} onRestored={onRestored} scope="character" />
      </SettingsGroup>

      <SettingsGroup id="settings-this-device" icon={Smartphone} title="This device" hint="Preferences and backups that apply to this browser, whichever character is open.">
      <Card>
        <SectionHeader icon={SettingsIcon} title="Appearance" />
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Theme</span>
            <span className={styles.settingHint}>
              Currently {theme === 'dark' ? 'Dark' : 'Light'}
            </span>
          </span>
          <button
            type="button"
            className={styles.themeToggle}
            onClick={onThemeToggle}
            aria-label={`Switch to ${nextTheme} theme`}
          >
            Switch to {nextTheme === 'dark' ? 'Dark' : 'Light'}
          </button>
        </div>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Text size</span>
            <span className={styles.settingHint}>
              Scales all text and spacing on this device. Currently {TEXT_SIZE_LABELS[textSize]}.
            </span>
          </span>
          <span role="group" aria-label="Text size" className={styles.textSizeGroup}>
            {TEXT_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                className={styles.themeToggle}
                aria-pressed={textSize === s}
                onClick={() => setTextSize(s)}
              >
                {TEXT_SIZE_LABELS[s]}
              </button>
            ))}
          </span>
        </div>
      </Card>

      {onDmModeChange && (
        <Card>
          <SectionHeader icon={Crown} title="Dungeon Master mode" />
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Run the app as a Dungeon Master</span>
              <span className={styles.settingHint}>
                Opens the DM workspace (campaigns, the Play page, party, encounters, library, journal, generators, treasure and party XP) instead of the player sheet. A preference for this
                device. Your characters stay saved, and you can reach them from the DM navigation.
              </span>
            </span>
            <label className={styles.toggleControl}>
              <input
                type="checkbox"
                checked={dmMode}
                aria-label="Dungeon Master mode"
                onChange={(e) => onDmModeChange(e.target.checked)}
              />
              <span>{dmMode ? 'On' : 'Off'}</span>
            </label>
          </div>
        </Card>
      )}
      <Card>
        <SectionHeader icon={Dices} title="Dice Rolling" />
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>
            <span className={styles.settingName}>Enter dice results manually</span>
            <span className={styles.settingHint}>
              A preference for this device, not a house rule. Turn it on if you roll
              physical dice: roll prompts then ask you to type the d20 result
              instead of rolling for you. Applies to every character.
            </span>
          </span>
          <label className={styles.toggleControl}>
            <input
              type="checkbox"
              checked={diceMode === 'manual'}
              aria-label="Enter dice results manually"
              onChange={(e) => setDiceMode(e.target.checked ? 'manual' : 'auto')}
            />
            <span>{diceMode === 'manual' ? 'Manual entry' : 'Auto-roll'}</span>
          </label>
        </div>
      </Card>

      {canInstall && (
        <Card>
          <SectionHeader icon={Download} title="Install App" />
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Install on this device</span>
              <span className={styles.settingHint}>
                Add the app to your device for quick, offline access. Shown only
                when your browser supports installation and the app is not
                already installed.
              </span>
            </span>
            <InstallPromptControl canInstall={canInstall} promptInstall={promptInstall} />
          </div>
        </Card>
      )}

      <DataBackupCard character={character} onImport={onImport} onOpenCharacter={onOpenCharacter} onRestored={onRestored} scope="device" />
      </SettingsGroup>
    </div>
  );
}

/** One labelled group of Settings cards (player UX report O11): what belongs to the character vs this device. */
function SettingsGroup({
  id,
  icon,
  title,
  hint,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.group} aria-labelledby={id}>
      <SectionHeader icon={icon} title={title} titleId={id} />
      <p className={styles.groupHint}>{hint}</p>
      {children}
    </section>
  );
}
