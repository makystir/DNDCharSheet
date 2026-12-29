import { useState } from 'react';
import type { ReactNode } from 'react';
import { Crown, Database, Printer, Settings as SettingsIcon, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import type { Character } from '../../types/character';
import { useDiceEntryMode } from '../../hooks/useDiceEntryMode';
import { TEXT_SIZES, useTextSize, type TextSize } from '../../hooks/useTextSize';

const TEXT_SIZE_LABELS: Record<TextSize, string> = { normal: 'Normal', large: 'Large', larger: 'Larger' };
import { useRollingHouseRules } from '../../hooks/useRollingHouseRules';
import { ROLLING_HOUSE_RULES, ROLLING_HOUSE_RULE_IDS } from '../../logic/house-rule-rolling';
import { getPrintPortrait, setPrintPortrait } from '../../logic/print-prefs';
import { resetOrientationTips } from '../../logic/orientation';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { Card } from '../shared/Card';
import { Button } from '../shared/Button';
import { CalculatedValue } from '../shared/CalculatedValue';
import { CollapsibleSection } from '../shared/CollapsibleSection';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { SectionHeader } from '../shared/SectionHeader';
import { InstallPromptControl } from '../shared/InstallPromptControl';
import { DataBackupCard } from '../settings/DataBackupCard';
import { DATA_BACKUP_TITLE } from '../../logic/data-backup';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import { resolveCompanionHouseRuleTooltip } from '../../logic/tooltip-content';
import { loyaltyEnabled, setCompanionHouseRule, sidekicksEnabled } from '../../logic/companions-actions';
import { rulesChangedFromBook, rulesSummaryText, withCoreRulesOnly } from '../../logic/rules-changes';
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
  /** Called after the welcome tips are reset, so the shell can show the tips card now. */
  onShowWelcomeTips?: () => void;
  /** Open the Start here (Help) sheet. */
  onOpenHelp?: () => void;
}

/**
 * The Settings tab, in the order players reach for things: Backup and share, Appearance, Optional rules,
 * Role, Print. Theme state remains owned by App; house-rule flags live on the character and are updated via
 * onChange (same pattern as CombatPage's rolledHp toggle). Rules-as-written stays the default: every rule here
 * is off unless the player turns it on, and "Core rules only" turns them all off again.
 *
 * Anchors kept for the Assistant and the palette: `settings-this-character` is the Optional rules heading
 * (what belongs to the character) and `settings-this-device` is the Appearance heading (this device).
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
  onShowWelcomeTips,
  onOpenHelp,
}: SettingsPageProps) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  // App-wide dice-entry preference (localStorage), not a character house rule.
  const { mode: diceMode, setMode: setDiceMode } = useDiceEntryMode();
  const { size: textSize, setSize: setTextSize } = useTextSize();
  // App-wide optional ability-score rolling methods (offered in the creation wizard).
  const { enabled: rollingRules, setEnabled: setRollingRule } = useRollingHouseRules();
  const [confirmingCore, setConfirmingCore] = useState(false);
  const [tipsShown, setTipsShown] = useState(false);
  const [printPortrait, setPrintPortraitState] = useState(getPrintPortrait);

  // PWA install affordance: only surface the "Install" card when the browser
  // signals the app is installable (and not already installed), so Settings
  // never shows a dead control. This is the SINGLE useInstallPrompt instance for
  // the Settings surface; the values are passed down to InstallPromptControl so
  // it does not register a second set of beforeinstallprompt/appinstalled
  // listeners for the same control.
  const { canInstall, promptInstall } = useInstallPrompt();

  const setHouseRule = (key: 'variantEncumbrance' | 'allowIllegalMulticlass' | 'bonusFeatsAfter20' | 'retraining' | 'replacementProficiency' | 'bastions' | 'crafting', on: boolean) =>
    onChange({ ...character, houseRules: { ...character.houseRules, [key]: on } });

  const variantEncumbrance = character.houseRules?.variantEncumbrance ?? false;
  const allowIllegalMulticlass = character.houseRules?.allowIllegalMulticlass ?? false;
  const bonusFeatsAfter20 = character.houseRules?.bonusFeatsAfter20 ?? false;
  const retraining = character.houseRules?.retraining ?? false;
  // On unless explicitly off (see HouseRules.replacementProficiency).
  const replacementProficiency = character.houseRules?.replacementProficiency !== false;
  const bastions = character.houseRules?.bastions ?? false;
  const crafting = character.houseRules?.crafting ?? false;
  const sidekicks = sidekicksEnabled(character);
  const loyalty = loyaltyEnabled(character);

  const changes = rulesChangedFromBook(character.houseRules, rollingRules);
  const applyCoreRulesOnly = () => {
    onChange(withCoreRulesOnly(character));
    for (const id of rollingRules) setRollingRule(id, false);
    setConfirmingCore(false);
  };

  return (
    <div className={styles.page}>
      <SettingsGroup id="settings-backup" icon={Database} title="Backup and share" hint={`${DATA_BACKUP_TITLE}: share a link with your DM, save your characters to a file and restore them.`}>
        <DataBackupCard character={character} onImport={onImport} onOpenCharacter={onOpenCharacter} onRestored={onRestored} />
      </SettingsGroup>

      <SettingsGroup id="settings-this-device" icon={SettingsIcon} title="Appearance" hint="Preferences for this browser. They stay on this device.">
        <Card>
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
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Welcome tips</span>
              <span className={styles.settingHint}>Bring back the tip cards you closed with Got it.</span>
              <span className={styles.settingHint} role="status">
                {tipsShown ? 'The tips card is back at the top of the Character page.' : ''}
              </span>
            </span>
            <button
              type="button"
              className={styles.themeToggle}
              onClick={() => {
                resetOrientationTips();
                setTipsShown(true);
                onShowWelcomeTips?.();
              }}
            >
              Show the welcome tips again
            </button>
          </div>
          {onOpenHelp && (
            <div className={styles.settingRow}>
              <span className={styles.settingLabel}>
                <span className={styles.settingName}>Help</span>
                <span className={styles.settingHint}>Short answers, the words the app uses, and the full guide.</span>
              </span>
              <button type="button" className={styles.themeToggle} onClick={onOpenHelp}>
                Start here
              </button>
            </div>
          )}
          {canInstall && (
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
          )}
        </Card>
      </SettingsGroup>

      <SettingsGroup
        id="settings-this-character"
        icon={SlidersHorizontal}
        title="Optional rules"
        hint="Off unless you turn them on. Core rules apply by default."
      >
        <Card>
          <div className={styles.summaryRow} data-testid="rules-summary">
            <span className={styles.summaryText}>
              <CalculatedValue label="Optional rules on" breakdown={changes.breakdown}>
                {rulesSummaryText(changes.total)}
              </CalculatedValue>
            </span>
            {changes.total > 0 && (
              <Button size="sm" onClick={() => setConfirmingCore(true)}>
                Core rules only
              </Button>
            )}
          </div>

          <h4 className={styles.subheading}>Character options</h4>
          <RuleRow
            name="Variant encumbrance"
            hint="Slows you down when your load passes Strength × 5 (Encumbered) and Strength × 10 (Heavily Encumbered)."
            source="Not a 2024 rule: an opt-in 2014-era variant (2014 PHB, Variant: Encumbrance). Off by default; the 2024 rule is a binary over/under capacity check."
            label="Use encumbrance penalties"
            checked={variantEncumbrance}
            onChange={(on) => setHouseRule('variantEncumbrance', on)}
          />
          <RuleRow
            name="Multiclass without prerequisites"
            hint="Take a level in a new class even if you miss its ability minimum (13+), with a warning."
            source="Not a 2024 rule: an opt-in house rule, off by default. It never overrides the rule against multiclassing into a class you already have."
            label="Ignore multiclass ability minimums"
            checked={allowIllegalMulticlass}
            onChange={(on) => setHouseRule('allowIllegalMulticlass', on)}
          />
          <RuleRow
            name="Bonus feats at level 20"
            hint="At level 20 in XP mode, earn one feat for every 30,000 XP above 355,000."
            source='PHB 2024 "Bonus Feats at Level 20" sidebar, an optional DM approach. Off by default. The slots appear under Feats on the Level Up page.'
            label="Extra feats past level 20"
            checked={bonusFeatsAfter20}
            onChange={(on) => setHouseRule('bonusFeatsAfter20', on)}
          />
          <RuleRow
            name="Retraining"
            hint="Adds a Retraining card on the Level Up page to swap a class skill or a subclass."
            source={'Tasha\'s Cauldron of Everything (2020, 5e / 2014 rules), "Changing a Skill" and "Changing Your Subclass". Not part of the 2024 rules; both changes need your DM\'s approval. A subclass swap shows its training days and gold cost. Off by default.'}
            label="Swap a skill or subclass later"
            checked={retraining}
            onChange={(on) => setHouseRule('retraining', on)}
          />
          <RuleRow
            name="Replacement proficiency"
            hint="If your class list has too few skills left, pick any other skill instead."
            source="When a pick's own list (for example your class skill list) has fewer unused entries than you must pick, because other sources already gave you them, the remaining picks may be any skill, tool or language of the same kind you do not have yet. Spell picks stay on their own list. When off, the requirement is lowered instead. The 2014 PHB had this rule; the 2024 PHB is silent. On by default, so Core rules only leaves it as it is."
            label="Pick any skill when your list runs out"
            checked={replacementProficiency}
            onChange={(on) => setHouseRule('replacementProficiency', on)}
          />

          <h4 className={styles.subheading}>Companion options</h4>
          <RuleRow
            name="Sidekicks"
            nameTooltip={resolveCompanionHouseRuleTooltip('sidekicks')}
            hint="Lets a creature of challenge rating 1/2 or lower gain a sidekick class on the Companions page."
            source="Adds sidekicks to the People tab of the Companions page. A sidekick gains an Expert, Spellcaster or Warrior class. Tasha's Cauldron of Everything (2020, 5e / 2014 rules), Sidekicks, in the Dungeon Master's Tools chapter. Not part of the 2024 rules. Off by default."
            label="Sidekicks"
            checked={sidekicks}
            onChange={(on) => onChange(setCompanionHouseRule(character, 'sidekicks', on))}
          />
          <RuleRow
            name="Loyalty"
            nameTooltip={resolveCompanionHouseRuleTooltip('loyalty')}
            hint="Tracks a Loyalty Score (0 to 20) for hirelings and NPC party members on the Companions page."
            source={'Dungeon Master\'s Guide 2024, "Loyalty". An optional rule, off by default. Your DM can also turn it on for the campaign.'}
            label="Track hireling loyalty"
            checked={loyalty}
            onChange={(on) => onChange(setCompanionHouseRule(character, 'loyalty', on))}
          />
          <RuleRow
            name="Bastions"
            hint="Adds a Properties card on the Inventory page for your Bastion: facilities, defenders, orders and events."
            source="DMG 2024 chapter 8, an optional rule. It uses the same rules as the DM's Bastions page, plus the Bastion turn counter. Off by default."
            label="Bastion"
            checked={bastions}
            onChange={(on) => setHouseRule('bastions', on)}
          />
          <RuleRow
            name="Crafting"
            hint="Adds a Crafting card on the Inventory page: materials and days for your gear, plus scroll costs."
            source="PHB 2024 Crafting Equipment (p. 233). These are core rules; this switch only shows the card. Off by default."
            label="Crafting"
            checked={crafting}
            onChange={(on) => setHouseRule('crafting', on)}
          />

          <CollapsibleSection title="Dice methods for new characters" storageKey="settings-creation-options" defaultExpanded={false}>
            <p className={styles.settingHint}>
              Extra ability score rolling methods offered in the character creation wizard. They apply to this device, not to a character.
            </p>
            {ROLLING_HOUSE_RULE_IDS.map((id) => {
              const rule = ROLLING_HOUSE_RULES[id];
              return (
                <RuleRow
                  key={id}
                  name={rule.name}
                  hint={rule.description}
                  source={`${rule.range} Not a 2024 rule: an opt-in house rule for this device, off by default. When on, it is offered as a rolling method in the character creation wizard.`}
                  label={`Enable ${rule.name}`}
                  checked={rollingRules.includes(id)}
                  onChange={(on) => setRollingRule(id, on)}
                />
              );
            })}
          </CollapsibleSection>
        </Card>
      </SettingsGroup>

      {onDmModeChange && (
        <SettingsGroup id="settings-role" icon={Crown} title="Role" hint="Who you are using the app as. Nothing is deleted when you switch.">
          <Card>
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
        </SettingsGroup>
      )}

      <SettingsGroup id="settings-print" icon={Printer} title="Print" hint="A paper or PDF copy of this character.">
        <Card>
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Print character sheet</span>
              <span className={styles.settingHint}>
                Opens your browser's print dialog with a clean, read-only one-page
                sheet (abilities, skills, saves, attacks, spells if a caster,
                inventory, class choices, and features). Save as PDF or print to paper.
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
          <div className={styles.settingRow}>
            <span className={styles.settingLabel}>
              <span className={styles.settingName}>Include the portrait</span>
              <span className={styles.settingHint}>
                Adds this character's portrait beside the name on the printout. Off by default to save ink.
              </span>
            </span>
            <label className={styles.toggleControl}>
              <input
                type="checkbox"
                checked={printPortrait}
                aria-label="Include the portrait when printing"
                onChange={(e) => {
                  setPrintPortrait(e.target.checked);
                  setPrintPortraitState(e.target.checked);
                }}
              />
              <span>{printPortrait ? 'On' : 'Off'}</span>
            </label>
          </div>
        </Card>
      </SettingsGroup>

      {confirmingCore && (
        <ConfirmDialog
          title="Core rules only"
          message={`Turn off ${changes.total} ${changes.total === 1 ? 'change' : 'changes'} from the book? Your other settings and your character's data stay as they are.`}
          confirmLabel="Core rules only"
          onConfirm={applyCoreRulesOnly}
          onCancel={() => setConfirmingCore(false)}
        >
          <ul>
            {changes.active.map((name) => (
              <li key={name}>{name}</li>
            ))}
            {changes.rolling > 0 && (
              <li>
                {changes.rolling} ability score rolling {changes.rolling === 1 ? 'method' : 'methods'} (this device)
              </li>
            )}
          </ul>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** One switch row: a short name, a hint carrying the rule's source, and an On/Off checkbox. */
function RuleRow({
  name,
  nameTooltip,
  hint,
  source,
  label,
  checked,
  onChange,
}: {
  name: string;
  nameTooltip?: Parameters<typeof MaybeContentTooltip>[0]['content'];
  hint: string;
  /** Where the rule comes from (book, edition, default). Shown on request so the main line stays short. */
  source?: string;
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className={styles.settingRow}>
      <span className={styles.settingLabel}>
        <span className={styles.settingName}>
          {nameTooltip ? <MaybeContentTooltip content={nameTooltip}>{name}</MaybeContentTooltip> : name}
          <span className={styles.ruleBadge}>Optional rule</span>
        </span>
        <span className={styles.settingHint}>{hint}</span>
        {source && (
          <details className={styles.settingSource}>
            <summary>Source</summary>
            <span className={styles.settingHint}>{source}</span>
          </details>
        )}
      </span>
      <label className={styles.toggleControl}>
        <input type="checkbox" checked={checked} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
        <span>{checked ? 'On' : 'Off'}</span>
      </label>
    </div>
  );
}

/** One labelled group of Settings cards. */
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
