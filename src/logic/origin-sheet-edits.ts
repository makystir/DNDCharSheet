/**
 * Edits to the origin choices that the wizard owns at creation, made on the sheet
 * afterwards (creation languages, Human Versatile and its picks, the background tool and
 * the background feat's picks). Pure: each function returns a new Character and never
 * mutates its input. The stored shapes are the ones the wizard writes
 * (CreationWizard buildCharacter and applyBackground), so an edit made here reads back
 * the same as a choice made in the wizard.
 *
 * PHB 2024 "Choose Languages" (Common plus two), "Human: Versatile" (an Origin feat),
 * "Backgrounds" (a tool proficiency; Artisan, Entertainer, Guard, Noble and Soldier choose
 * the kind) and chapter 5 "Origin Feats" (Crafter, Musician, Skilled, Magic Initiate picks).
 */

import type { Ability, Character, FeatSelection, SkillId } from '../types/character';
import { getBackground } from '../data/backgrounds';
import type { BackgroundAbilityAllocation } from './backgrounds';
import { backgroundToolName } from './backgrounds';
import { applyFeat } from './feats';
import { CREATION_LANGUAGE_CHOICES } from './languages';
import { backgroundFeatOwnChoices } from './origin-feats';

/** The proficiency picks of an Origin feat as the sheet editor holds them (the wizard's OriginFeatPicks shape). */
export interface OriginPicks {
  skills: SkillId[];
  tools: string[];
  spells?: NonNullable<FeatSelection['choices']>['spells'];
}

/** No picks made. */
export const NO_ORIGIN_PICKS: OriginPicks = { skills: [], tools: [] };

/** Origin picks as feat choices, or undefined when nothing is picked. */
export function originPicksAsChoices(p: OriginPicks): FeatSelection['choices'] | undefined {
  const spells =
    p.spells && (p.spells.cantrips.length > 0 || p.spells.level1.length > 0 || p.spells.ability) ? p.spells : undefined;
  if (p.skills.length === 0 && p.tools.length === 0 && !spells) return undefined;
  return {
    ...(p.skills.length > 0 ? { skills: [...p.skills] } : {}),
    ...(p.tools.length > 0 ? { tools: [...p.tools] } : {}),
    ...(spells
      ? { spells: { cantrips: [...spells.cantrips], level1: [...spells.level1], ...(spells.ability ? { ability: spells.ability } : {}) } }
      : {}),
  };
}

/** Feat choices as editor picks. */
export function choicesAsOriginPicks(choices: FeatSelection['choices'] | undefined): OriginPicks {
  return {
    skills: [...(choices?.skills ?? [])],
    tools: [...(choices?.tools ?? [])],
    ...(choices?.spells ? { spells: choices.spells } : {}),
  };
}

/** The creation languages chosen (Common is implicit), capped at two (PHB 2024 "Choose Languages", L1627). */
export function setCreationLanguages(character: Character, chosen: readonly string[]): Character {
  const next = [...new Set(chosen)].slice(0, CREATION_LANGUAGE_CHOICES);
  return { ...character, languages: { ...character.languages, chosen: next } };
}

/** Human Versatile (PHB 2024 "Human", L8252): choose the feat. Changing it clears the old feat's picks. */
export function setVersatileFeat(character: Character, featId: string): Character {
  if (!character.species) return character;
  const { versatileFeat: _feat, versatileFeatChoices: _choices, ...rest } = character.species;
  return { ...character, species: featId === '' ? rest : { ...rest, versatileFeat: featId } };
}

/** Human Versatile: the chosen feat's own picks. */
export function setVersatilePicks(character: Character, picks: OriginPicks): Character {
  if (!character.species?.versatileFeat) return character;
  const { versatileFeatChoices: _choices, ...rest } = character.species;
  const choices = originPicksAsChoices(picks);
  return { ...character, species: choices ? { ...rest, versatileFeatChoices: choices } : rest };
}

/** The level 0 feat selection the background's Origin feat is stored in, with its index. */
function backgroundFeatSelection(character: Character): { selection: FeatSelection; index: number } | undefined {
  const bg = getBackground(character.backgroundSelection?.id);
  const feats = character.advancement?.feats ?? [];
  const index = feats.findIndex((f) => f.level === 0 && f.grantedBy === undefined && f.featId === bg?.originFeatId);
  return index < 0 ? undefined : { selection: feats[index], index };
}

/**
 * Write the background's tool and the feat picks into the level 0 selection together, as
 * applyBackground does: its `choices.skills` holds the background's two skills then the
 * feat's skills; `choices.tools` holds the background tool then the feat's tools.
 */
function writeBackgroundSelection(character: Character, tool: string | undefined, picks: OriginPicks, now: number): Character {
  const bg = getBackground(character.backgroundSelection?.id);
  if (!bg) return character;
  const tools = [...(tool ? [tool] : []), ...picks.tools];
  const choices: NonNullable<FeatSelection['choices']> = {
    skills: [...bg.skills, ...picks.skills],
    tools: tools.length > 0 ? tools : undefined,
    ...(picks.spells ? { spells: picks.spells } : {}),
    notes: `Background: ${bg.name}`,
  };
  const found = backgroundFeatSelection(character);
  if (!found) {
    // An imported save with no background feat record: add one, with no ability increases (scores are unchanged).
    return applyFeat(character, { featId: bg.originFeatId, level: 0, abilityIncreases: {}, choices }, now);
  }
  const feats = [...(character.advancement?.feats ?? [])];
  feats[found.index] = { ...found.selection, choices: { ...found.selection.choices, ...choices, tools: choices.tools } };
  if (!picks.spells) delete feats[found.index].choices!.spells;
  return { ...character, advancement: { ...character.advancement, feats } };
}

/**
 * The background's tool proficiency (PHB 2024 "Backgrounds"). Stored as its display name
 * on `backgroundSelection.toolProficiency` and in the level 0 feat selection, like the wizard.
 */
export function setBackgroundTool(character: Character, tool: string, now: number): Character {
  const bg = getBackground(character.backgroundSelection?.id);
  if (!bg || !character.backgroundSelection) return character;
  const name = backgroundToolName(bg, tool);
  const picks = choicesAsOriginPicks(backgroundFeatOwnChoices(character));
  const withTool: Character = {
    ...character,
    backgroundSelection: { ...character.backgroundSelection, toolProficiency: name },
  };
  // A feat without picks (Alert, Lucky...) keeps no selection of its own to write the tool into.
  return backgroundFeatSelection(character) || picks.tools.length > 0 ? writeBackgroundSelection(withTool, name, picks, now) : withTool;
}

/** The background feat's own picks (Crafter, Musician, Skilled, Magic Initiate; PHB 2024 chapter 5). */
export function setBackgroundFeatPicks(character: Character, picks: OriginPicks, now: number): Character {
  return writeBackgroundSelection(character, character.backgroundSelection?.toolProficiency, picks, now);
}

/**
 * Choose the background on the sheet, for a character that has none (a "Skip the Wizard" sheet, G-01 of the
 * assistant nudge audit). It records the background, grants its two skills and its fixed tool, and adds its Origin
 * feat as the level 0 selection with no ability increases yet; the ability split, a category tool and the feat's
 * own picks are then owed through the normal items. It grants NO equipment or gold: the player adds items on the
 * Inventory page. PHB 2024 "Parts of a Background" (skills, tool, Origin feat, ability increases).
 */
export function chooseBackground(character: Character, backgroundId: string, now: number): Character {
  const bg = getBackground(backgroundId);
  if (!bg || character.backgroundSelection) return character;
  // A specific tool is stored by display name, like the wizard; a category tool stays unset until the player picks it.
  const tool = bg.tool.id ? backgroundToolName(bg, bg.tool.id) : undefined;
  const hasNote = (character.background ?? '').trim().length > 0;
  const withSelection: Character = {
    ...character,
    ...(hasNote ? {} : { background: bg.name }),
    backgroundSelection: { id: bg.id as NonNullable<Character['backgroundSelection']>['id'], abilities: [], ...(tool ? { toolProficiency: tool } : {}) },
  };
  const skills = { ...(withSelection.skills ?? {}) };
  for (const skillId of bg.skills) skills[skillId] = { ...skills[skillId], proficient: true };
  return writeBackgroundSelection({ ...withSelection, skills }, tool, NO_ORIGIN_PICKS, now);
}

/**
 * Record the background's ability increases (PHB 2024 "Parts of a Background" and "Adjust Ability Scores": +2 to one and
 * +1 to another of the three listed abilities, or +1 to all three; none above 20). Written to the background selection and
 * to the background feat's level 0 selection, where effectiveAbilityScores sums it, like the wizard's applyBackground.
 * An empty list clears the increases. The caller validates the split (isBackgroundAbilityAllocationValid).
 */
export function setBackgroundAbilities(character: Character, allocation: readonly BackgroundAbilityAllocation[], now: number): Character {
  const bg = getBackground(character.backgroundSelection?.id);
  if (!bg || !character.backgroundSelection) return character;
  const abilityIncreases: Partial<Record<Ability, number>> = {};
  for (const { ability, amount } of allocation) abilityIncreases[ability] = (abilityIncreases[ability] ?? 0) + amount;
  const withSelection: Character = {
    ...character,
    backgroundSelection: { ...character.backgroundSelection, abilities: allocation.map((a) => ({ ...a })) },
  };
  const found = backgroundFeatSelection(withSelection);
  if (!found) {
    // An imported save with no background feat record: add one carrying the increases.
    const choices: NonNullable<FeatSelection['choices']> = { skills: [...bg.skills], notes: `Background: ${bg.name}` };
    return applyFeat(withSelection, { featId: bg.originFeatId, level: 0, abilityIncreases, choices }, now);
  }
  const feats = [...(withSelection.advancement?.feats ?? [])];
  feats[found.index] = { ...found.selection, abilityIncreases };
  return { ...withSelection, advancement: { ...withSelection.advancement, feats } };
}
