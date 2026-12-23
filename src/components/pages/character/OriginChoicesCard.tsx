import { Compass } from 'lucide-react';
import type { Character } from '../../../types/character';
import { BACKGROUND_LIST, getBackground } from '../../../data/backgrounds';
import { Card } from '../../shared/Card';
import { SectionHeader } from '../../shared/SectionHeader';
import { LanguagePicker } from '../../creation/LanguagePicker';
import { BackgroundToolPicker } from '../../creation/BackgroundToolPicker';
import { VersatileFeatPicker } from '../../creation/VersatileFeatPicker';
import { OriginFeatChoices } from '../../creation/OriginFeatChoices';
import { BackgroundAbilitiesEditor } from './BackgroundAbilitiesEditor';
import { backgroundToolName } from '../../../logic/backgrounds';
import { speciesLanguageSuggestions } from '../../../logic/creation-guidance';
import { LANGUAGES, knownLanguages } from '../../../logic/languages';
import { backgroundFeatOwnChoices, originFeatHasPicks, sanitizeFeatChoices } from '../../../logic/origin-feats';
import {
  choicesAsOriginPicks,
  chooseBackground,
  setBackgroundFeatPicks,
  setBackgroundTool,
  setCreationLanguages,
  setVersatileFeat,
  setVersatilePicks,
} from '../../../logic/origin-sheet-edits';
import { proficienciesAlreadyGranted } from '../../../logic/proficiency-granted';
import { resolveSpecies } from '../../../logic/species';
import styles from './OriginChoicesCard.module.css';

interface OriginChoicesCardProps {
  character: Character;
  onChange: (next: Character) => void;
}

/**
 * The origin choices the wizard makes at creation, editable on the sheet: creation
 * languages, Human Versatile and its picks, the background's tool and the background
 * feat's picks. Each editor carries the `fix-<anchor>` id the Assistant and "Finish
 * setting up" link to (languages, versatile, background-tool, background-feat). The card
 * renders only when at least one editor applies, so it never shows on a character with no
 * species or background.
 *
 * No rule is computed here: counts, lists and caps come from logic/languages,
 * logic/origin-feats and logic/origin-sheet-edits.
 */
export function OriginChoicesCard({ character, onChange }: OriginChoicesCardProps) {
  const species = resolveSpecies(character);
  const background = getBackground(character.backgroundSelection?.id);
  const chosenLanguages = character.languages?.chosen ?? [];
  const showLanguages = species !== undefined || chosenLanguages.length > 0;
  const showVersatile = character.species?.id === 'human';
  const showTool = background?.tool.category !== undefined && character.backgroundSelection !== undefined;
  const showBackgroundFeat = background !== undefined && originFeatHasPicks(background.originFeatId);
  // A sheet with no background offers the chooser (G-01); it grants no equipment, only the background's skills, tool and Origin feat.
  const showChooser = background === undefined;
  // The +2/+1 or +1/+1/+1 split is owed by every background (G-03), and editable any time.
  const showAbilities = background !== undefined && character.backgroundSelection !== undefined;
  if (!showLanguages && !showVersatile && !showTool && !showBackgroundFeat && !showChooser && !showAbilities) return null;

  const now = () => Date.now();
  const versatileFeat = character.species?.versatileFeat ?? '';
  const versatilePicks = choicesAsOriginPicks(sanitizeFeatChoices(character.species?.versatileFeatChoices));
  const backgroundPicks = choicesAsOriginPicks(backgroundFeatOwnChoices(character));
  const toolName = background ? backgroundToolName(background, character.backgroundSelection?.toolProficiency) : undefined;

  return (
    <Card>
      <SectionHeader icon={Compass} title="Origin choices" />
      <p className={styles.intro}>
        Choices your species and background offer at creation. Change them here at any time.
      </p>
      <div className={styles.editors}>
        {showChooser && (
          <div id="fix-foundation-background" tabIndex={-1} className={styles.editor} data-testid="origin-editor-background-choose">
            <label htmlFor="origin-background-choose">Background</label>
            <select
              id="origin-background-choose"
              value=""
              onChange={(e) => {
                if (e.target.value !== '') onChange(chooseBackground(character, e.target.value, now()));
              }}
            >
              <option value="">Choose a background</option>
              {BACKGROUND_LIST.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <p className={styles.cite}>
              PHB 2024 &quot;Parts of a Background&quot;: two skills, a tool, an Origin feat and ability increases. Choosing one here adds no equipment.
            </p>
          </div>
        )}
        {showLanguages && (
          <div id="fix-languages" tabIndex={-1} className={styles.editor} data-testid="origin-editor-languages">
            <LanguagePicker
              chosen={chosenLanguages}
              onChange={(next) => onChange(setCreationLanguages(character, next))}
              known={knownLanguages(character)}
              suggestions={speciesLanguageSuggestions(character.species?.id).filter((l) => LANGUAGES.includes(l))}
              speciesName={species?.name}
              unavailable={proficienciesAlreadyGranted(character, 'language', ['creation-languages'])}
              collapseUnselected
              sessionKey={`${character.id}:languages`}
            />
            <p className={styles.cite}>PHB 2024 &quot;Choose Languages&quot;: Common plus two languages you roll or choose.</p>
          </div>
        )}
        {showVersatile && (
          <div id="fix-versatile" tabIndex={-1} className={styles.editor} data-testid="origin-editor-versatile">
            <VersatileFeatPicker
              value={versatileFeat}
              onChange={(featId) => onChange(setVersatileFeat(character, featId))}
              backgroundFeatId={background?.originFeatId}
              backgroundName={background?.name}
            />
            {versatileFeat !== '' && (
              <OriginFeatChoices
                featId={versatileFeat}
                source="Versatile"
                picks={versatilePicks}
                onChange={(next) => onChange(setVersatilePicks(character, next))}
                unavailableSkills={proficienciesAlreadyGranted(character, 'skill', ['versatile-feat'])}
                unavailableTools={proficienciesAlreadyGranted(character, 'tool', ['versatile-feat'])}
                unavailableSpells={proficienciesAlreadyGranted(character, 'spell', ['versatile-feat'])}
                collapseSpells
                sessionKey={`${character.id}:origin-versatile`}
              />
            )}
            <p className={styles.cite}>PHB 2024 &quot;Human&quot;: Versatile gives an Origin feat of your choice.</p>
          </div>
        )}
        {showAbilities && background && (
          <div id="fix-background-abilities" tabIndex={-1} className={styles.editor} data-testid="origin-editor-background-abilities">
            <BackgroundAbilitiesEditor
              key={JSON.stringify(character.backgroundSelection?.abilities ?? [])}
              character={character}
              background={background}
              onChange={onChange}
            />
            <p className={styles.cite}>PHB 2024 &quot;Parts of a Background&quot;: increase one score by 2 and another by 1, or three scores by 1.</p>
          </div>
        )}
        {showTool && background && (
          <div id="fix-background-tool" tabIndex={-1} className={styles.editor} data-testid="origin-editor-background-tool">
            <BackgroundToolPicker
              background={background}
              value={toolName ?? ''}
              onChange={(tool) => onChange(setBackgroundTool(character, tool, now()))}
              id="origin-background-tool"
              unavailable={proficienciesAlreadyGranted(character, 'tool', ['background-tool'])}
            />
            <p className={styles.cite}>PHB 2024 &quot;Backgrounds&quot;: a tool proficiency of your choice.</p>
          </div>
        )}
        {showBackgroundFeat && background && (
          <div id="fix-background-feat" tabIndex={-1} className={styles.editor} data-testid="origin-editor-background-feat">
            <OriginFeatChoices
              featId={background.originFeatId}
              source="background"
              picks={backgroundPicks}
              onChange={(next) => onChange(setBackgroundFeatPicks(character, next, now()))}
              unavailableSkills={proficienciesAlreadyGranted(character, 'skill', ['background-feat'])}
              unavailableTools={proficienciesAlreadyGranted(character, 'tool', ['background-feat'])}
              unavailableSpells={proficienciesAlreadyGranted(character, 'spell', ['background-feat'])}
              collapseSpells
              sessionKey={`${character.id}:origin-background`}
            />
            <p className={styles.cite}>PHB 2024 chapter 5 &quot;Origin Feats&quot;: Crafter, Musician, Skilled and Magic Initiate picks.</p>
          </div>
        )}
      </div>
    </Card>
  );
}
