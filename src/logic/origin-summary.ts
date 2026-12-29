/**
 * The compact, read-only view of the Overview "Origin choices" card: one summary row per block (background,
 * ability increases, tool, Origin feat, Human Versatile, languages) and a one-line header summary.
 *
 * Pure. It reads what the editors read and invents no rule: which blocks apply uses the same conditions the
 * editors always used, and "owed" comes from `characterCompleteness` (the Assistant's To do list), so the
 * card, the wizard and the Assistant cannot disagree about what is still to do. Nothing here writes data.
 *
 * Sources: PHB 2024 "Parts of a Background" (ability increases, skills, tool, Origin feat), "Choose Languages"
 * (Common plus two), "Human" (Versatile Origin feat), chapter 5 "Origin Feats" (the picks).
 */
import type { Ability, Character } from '../types/character';
import { ABILITY_ABBR, ABILITY_NAMES, SKILLS } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { getFeat } from '../data/feats';
import { getSpell } from '../data/spells';
import { backgroundToolName } from './backgrounds';
import type { Breakdown } from './breakdown';
import { characterCompleteness } from './completeness';
import { featAbilityScores } from './feats';
import { knownLanguages } from './languages';
import { backgroundFeatOwnChoices, originFeatHasPicks, sanitizeFeatChoices } from './origin-feats';
import { setBackgroundAbilities } from './origin-sheet-edits';
import { resolveSpecies } from './species';

export type OriginBlockId = 'background' | 'abilities' | 'tool' | 'originFeat' | 'versatile' | 'languages';

/** What a chip's tooltip is made from. `ability` carries its own breakdown; the others resolve from a catalog id. */
export type OriginChipTip =
  | { kind: 'language' | 'feat' | 'spell' | 'skill' | 'background'; id: string }
  | { kind: 'tool'; name: string; category: 'gaming-set' | 'artisans-tools' | 'musical-instrument' | undefined }
  | { kind: 'ability'; label: string; breakdown: Breakdown };

export interface OriginChip {
  text: string;
  tip?: OriginChipTip;
}

export interface OriginBlockSummary {
  id: OriginBlockId;
  /** The `fix-<anchor>` the Assistant and "Finish setting up" link to. */
  anchor: string;
  /** Short row label. */
  label: string;
  /** A choice is owed (a To do exists): the block is open and cannot be closed. */
  owed: boolean;
  /** Whether the block has an editor to open (a feat without picks and a finished background have none). */
  hasEditor: boolean;
  chips: OriginChip[];
}

export interface OriginSummary {
  headline: string;
  owedCount: number;
  blocks: OriginBlockSummary[];
}

/** The `fix-<anchor>` each completeness item points at on the Overview, mapped to the block that owns it. */
export const ANCHOR_TO_BLOCK: Record<string, OriginBlockId> = {
  'foundation-background': 'background',
  'background-abilities': 'abilities',
  'background-tool': 'tool',
  'background-feat': 'originFeat',
  versatile: 'versatile',
  languages: 'languages',
};

const titleAbbr = (a: Ability): string => ABILITY_ABBR[a][0] + ABILITY_ABBR[a].slice(1).toLowerCase();

const skillName = (id: string): string => SKILLS.find((s) => s.id === id)?.name ?? id;

/** One chip for the feat plus one per pick (skills, tools, cantrips, level 1 spell, spellcasting ability). */
function featChips(featId: string, choices: ReturnType<typeof sanitizeFeatChoices>): OriginChip[] {
  const chips: OriginChip[] = [{ text: getFeat(featId)?.name ?? featId, tip: { kind: 'feat', id: featId } }];
  for (const s of choices?.skills ?? []) chips.push({ text: skillName(s), tip: { kind: 'skill', id: s } });
  for (const t of choices?.tools ?? []) chips.push({ text: t });
  for (const id of choices?.spells?.cantrips ?? []) chips.push({ text: getSpell(id)?.name ?? id, tip: { kind: 'spell', id } });
  for (const id of choices?.spells?.level1 ?? []) chips.push({ text: getSpell(id)?.name ?? id, tip: { kind: 'spell', id } });
  if (choices?.spells?.ability) chips.push({ text: `${titleAbbr(choices.spells.ability)} casting` });
  return chips;
}

export function originSummary(character: Character): OriginSummary {
  const species = resolveSpecies(character);
  const background = getBackground(character.backgroundSelection?.id);
  const chosenLanguages = character.languages?.chosen ?? [];
  const showLanguages = species !== undefined || chosenLanguages.length > 0;
  const showVersatile = character.species?.id === 'human';
  const showTool = background?.tool.category !== undefined && character.backgroundSelection !== undefined;
  const showAbilities = background !== undefined && character.backgroundSelection !== undefined;

  const owedBlocks = new Set<OriginBlockId>();
  for (const item of characterCompleteness(character)) {
    if (item.fix.page !== 'character' || item.fix.subTab !== 'identity' || item.fix.anchor === undefined) continue;
    const block = ANCHOR_TO_BLOCK[item.fix.anchor];
    if (block) owedBlocks.add(block);
  }
  const blocks: OriginBlockSummary[] = [];

  // Background: the chooser when none exists (owed), otherwise a read-only row (no editor).
  if (background === undefined) {
    blocks.push({ id: 'background', anchor: 'foundation-background', label: 'Background', owed: true, hasEditor: true, chips: [] });
  } else {
    const chips: OriginChip[] = [{ text: background.name, tip: { kind: 'background', id: background.id } }];
    for (const s of background.skills) chips.push({ text: skillName(s), tip: { kind: 'skill', id: s } });
    if (background.tool.category === undefined) chips.push({ text: background.tool.label });
    blocks.push({ id: 'background', anchor: 'foundation-background', label: 'Background', owed: false, hasEditor: false, chips });
  }

  if (showAbilities && background) {
    const before = featAbilityScores(setBackgroundAbilities(character, [], 0));
    const chips = (character.backgroundSelection?.abilities ?? []).map((a): OriginChip => ({
      text: `${titleAbbr(a.ability)} +${a.amount}`,
      tip: {
        kind: 'ability',
        label: `${ABILITY_NAMES[a.ability]} with this background`,
        breakdown: {
          total: before[a.ability] + a.amount,
          components: [
            { label: 'Score without the background', value: before[a.ability] },
            { label: `${background.name} increase`, value: a.amount },
          ],
        },
      },
    }));
    blocks.push({ id: 'abilities', anchor: 'background-abilities', label: 'Ability increases', owed: owedBlocks.has('abilities'), hasEditor: true, chips });
  }

  if (showTool && background) {
    const name = backgroundToolName(background, character.backgroundSelection?.toolProficiency);
    blocks.push({
      id: 'tool',
      anchor: 'background-tool',
      label: 'Tool',
      owed: owedBlocks.has('tool'),
      hasEditor: true,
      chips: name ? [{ text: name, tip: { kind: 'tool', name, category: background.tool.category } }] : [],
    });
  }

  if (background) {
    blocks.push({
      id: 'originFeat',
      anchor: 'background-feat',
      label: 'Origin feat',
      owed: owedBlocks.has('originFeat'),
      hasEditor: originFeatHasPicks(background.originFeatId),
      chips: featChips(background.originFeatId, backgroundFeatOwnChoices(character)),
    });
  }

  if (showVersatile) {
    const featId = character.species?.versatileFeat ?? '';
    blocks.push({
      id: 'versatile',
      anchor: 'versatile',
      label: 'Versatile feat',
      owed: owedBlocks.has('versatile'),
      hasEditor: true,
      chips: featId === '' ? [] : featChips(featId, sanitizeFeatChoices(character.species?.versatileFeatChoices)),
    });
  }

  const languages = showLanguages ? knownLanguages(character) : [];
  if (showLanguages) {
    blocks.push({
      id: 'languages',
      anchor: 'languages',
      label: 'Languages',
      owed: owedBlocks.has('languages'),
      hasEditor: true,
      chips: languages.map((id) => ({ text: titleCase(id), tip: { kind: 'language', id } })),
    });
  }

  const owedCount = blocks.filter((b) => b.owed).length;
  const parts: string[] = [];
  if (background) {
    parts.push(background.name);
    parts.push(getFeat(background.originFeatId)?.name ?? background.originFeatId);
  } else {
    parts.push('No background yet');
  }
  if (showVersatile && character.species?.versatileFeat) {
    parts.push(`Versatile: ${getFeat(character.species.versatileFeat)?.name ?? character.species.versatileFeat}`);
  }
  if (showLanguages && languages.length > 0) {
    parts.push(languages.length <= 3 ? languages.map(titleCase).join(', ') : `${languages.length} languages`);
  }
  const increases = character.backgroundSelection?.abilities ?? [];
  if (background && increases.length > 0) parts.push(increases.map((a) => `+${a.amount} ${titleAbbr(a.ability)}`).join(', '));
  if (owedCount > 0) parts.push(`${owedCount} To do`);
  return { headline: parts.join(' \u00B7 '), owedCount, blocks };
}

function titleCase(id: string): string {
  // PHB 2024 Rogue (Thieves' Cant): the id has no apostrophe, the feature name does.
  if (id === 'thieves-cant') return "Thieves' Cant";
  return id
    .split('-')
    .map((p) => (p.length > 0 ? p[0].toUpperCase() + p.slice(1) : p))
    .join(' ');
}
