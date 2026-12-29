import { Compass } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';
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
import type { OriginBlockId } from '../../../logic/origin-summary';
import { originSummary } from '../../../logic/origin-summary';
import { OriginBlock } from './OriginBlock';
import { speciesLanguageSuggestions } from '../../../logic/creation-guidance';
import { LANGUAGES, knownLanguages } from '../../../logic/languages';
import { backgroundFeatOwnChoices, sanitizeFeatChoices } from '../../../logic/origin-feats';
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
 *
 * Compact layout: one row per block (logic/origin-summary) with its values as chips and one Edit control that opens the
 * block's existing editor. A block with a choice owed is open and cannot be closed; the others are closed. Nothing is
 * removed: the editors, the `fix-<anchor>` ids and the stored shapes are unchanged.
 */
export function OriginChoicesCard({ character, onChange }: OriginChoicesCardProps) {
  const titleId = useId();
  const summaryId = useId();
  const species = resolveSpecies(character);
  const background = getBackground(character.backgroundSelection?.id);
  const chosenLanguages = character.languages?.chosen ?? [];
  const summary = originSummary(character);
  if (summary.blocks.length === 0) return null;
  const block = (id: OriginBlockId) => summary.blocks.find((b) => b.id === id);

  const now = () => Date.now();
  const versatileFeat = character.species?.versatileFeat ?? '';
  const versatilePicks = choicesAsOriginPicks(sanitizeFeatChoices(character.species?.versatileFeatChoices));
  const backgroundPicks = choicesAsOriginPicks(backgroundFeatOwnChoices(character));
  const toolName = background ? backgroundToolName(background, character.backgroundSelection?.toolProficiency) : undefined;
  const row = (id: OriginBlockId, testId: string, source: string | undefined, editor: ReactNode) => {
    const b = block(id);
    if (!b) return null;
    return (
      <OriginBlock key={id} summary={b} source={source} sessionKey={`${character.id}:${id}`} testId={testId}>
        {editor}
      </OriginBlock>
    );
  };

  return (
    <Card>
      <div role="region" aria-labelledby={titleId} aria-describedby={summaryId}>
        <SectionHeader icon={Compass} title="Origin choices" titleId={titleId} />
        <p id={summaryId} className={styles.summary} data-testid="origin-summary">
          {summary.headline}
        </p>
        <div className={styles.editors}>
          {block('background') &&
            (background === undefined ? (
              <OriginBlock
                summary={block('background')!}
                source={'PHB 2024 "Parts of a Background": two skills, a tool, an Origin feat and ability increases. Choosing one here adds no equipment.'}
                sessionKey={`${character.id}:background`}
                testId="origin-editor-background-choose"
              >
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
              </OriginBlock>
            ) : (
              <OriginBlock summary={block('background')!} sessionKey={`${character.id}:background`} />
            ))}
          {background &&
            row(
              'abilities',
              'origin-editor-background-abilities',
              'PHB 2024 "Parts of a Background": increase one score by 2 and another by 1, or three scores by 1.',
              <BackgroundAbilitiesEditor
                key={JSON.stringify(character.backgroundSelection?.abilities ?? [])}
                character={character}
                background={background}
                onChange={onChange}
              />,
            )}
          {background &&
            row(
              'tool',
              'origin-editor-background-tool',
              'PHB 2024 "Backgrounds": a tool proficiency of your choice.',
              <BackgroundToolPicker
                background={background}
                value={toolName ?? ''}
                onChange={(tool) => onChange(setBackgroundTool(character, tool, now()))}
                id="origin-background-tool"
                unavailable={proficienciesAlreadyGranted(character, 'tool', ['background-tool'])}
              />,
            )}
          {background &&
            (block('originFeat')?.hasEditor ? (
              row(
                'originFeat',
                'origin-editor-background-feat',
                'PHB 2024 chapter 5 "Origin Feats": Crafter, Musician, Skilled and Magic Initiate picks.',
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
                />,
              )
            ) : (
              row('originFeat', 'origin-editor-background-feat', undefined, null)
            ))}
          {row(
            'versatile',
            'origin-editor-versatile',
            'PHB 2024 "Human": Versatile gives an Origin feat of your choice.',
            <>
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
            </>,
          )}
          {row(
            'languages',
            'origin-editor-languages',
            'PHB 2024 "Choose Languages": Common plus two languages you roll or choose.',
            <LanguagePicker
              chosen={chosenLanguages}
              onChange={(next) => onChange(setCreationLanguages(character, next))}
              known={knownLanguages(character)}
              suggestions={speciesLanguageSuggestions(character.species?.id).filter((l) => LANGUAGES.includes(l))}
              speciesName={species?.name}
              unavailable={proficienciesAlreadyGranted(character, 'language', ['creation-languages'])}
              collapseUnselected
              sessionKey={`${character.id}:languages`}
            />,
          )}
        </div>
      </div>
    </Card>
  );
}
