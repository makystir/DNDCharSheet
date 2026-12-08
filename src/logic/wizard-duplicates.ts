/**
 * Clean-up of duplicate proficiency picks in the creation wizard (wizard audit Q2: duplicates are
 * prevented). The pickers already disable what another source grants; this catches the picks that
 * BECOME duplicates after an earlier change (a new background, a different Origin feat, a Class
 * Features pick) or arrive in an old draft. The pick that is later in the order of authority is
 * removed and the notice names what now grants it, so the player chooses a replacement.
 *
 * Order of authority (earlier wins): fixed grants (class, background, species), the background's
 * tool, the class tool picks, the background feat's picks, the Human Versatile feat's picks, the
 * class spell picks, the Pact of the Tome picks. Skill picks of the class and the species are
 * handled by skill-picks.ts (dropDuplicateSkillPicks) when the background or species changes.
 *
 * Pure: no React, no storage. See proficiency-granted.ts for the rules and the shared lists.
 */

import type { Character, ClassChoiceKey, SkillId } from '../types/character';
import { SKILLS } from '../types/character';
import { getBackground } from '../data/backgrounds';
import { getClass } from '../data/classes';
import { getFeat } from '../data/feats';
import { getSpell, type SpellId } from '../data/spells';
import { backgroundToolName } from './backgrounds';
import type { WizardFeatures } from './creation-features';
import type { OriginPicks } from './origin-sheet-edits';
import type { WizardSpellPicks } from './pact-tome';
import {
  findDuplicatePicks,
  proficienciesAlreadyGranted,
  toolNameForOption,
  type PickGroup,
  type RemovedPick,
} from './proficiency-granted';
import { startingSpellPools } from './starting-spells';

/** What the wizard holds that can grant a duplicate. */
export interface WizardDuplicateInput {
  /** The character the wizard would build now. */
  preview: Character;
  classId: string;
  /** The background tool chosen on the Background step ('' when none). */
  toolProficiency: string;
  originPicks: OriginPicks;
  versatilePicks: OriginPicks;
  features: WizardFeatures;
  chosenLanguages: readonly string[];
  grantedLanguages: readonly string[];
  spellPicks: WizardSpellPicks;
  skillChoices: readonly SkillId[];
  speciesChoices: Readonly<Record<string, string>>;
}

/** The cleaned state; each field is the input object itself when nothing changed. */
export interface WizardDuplicateResult {
  toolProficiency: string;
  originPicks: OriginPicks;
  versatilePicks: OriginPicks;
  features: WizardFeatures;
  chosenLanguages: readonly string[];
  grantedLanguages: readonly string[];
  spellPicks: WizardSpellPicks;
  removed: RemovedPick[];
}

const CLASS_TOOL_KEYS: readonly ClassChoiceKey[] = ['bard.instruments', 'monk.tool'];
const ALL_TOOL_SOURCES: readonly string[] = [
  'background-tool',
  'background-feat',
  'versatile-feat',
  'class-choice:bard.instruments',
  'class-choice:monk.tool',
  'class-choice:fighter.studentOfWarTool',
  'class-choice:bard.multiclassInstrument',
];

/** One fixed group per held key, so each keeps its own source. */
function fixedGroups(held: Readonly<Record<string, string>>, prefix: string): PickGroup[] {
  return Object.entries(held).map(([key, label]) => ({ id: `${prefix}:${key}`, label, items: [key], fixed: true }));
}

const skillNameOf = (id: string): string => SKILLS.find((s) => s.id === id)?.name ?? id;
const languageNameOf = (id: string): string => id.split('-').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

const same = <T,>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Remove the duplicate picks, or return undefined when there are none. */
export function reconcileWizardDuplicates(input: WizardDuplicateInput): WizardDuplicateResult | undefined {
  const { preview } = input;
  const removed: RemovedPick[] = [];
  const background = getBackground(preview.backgroundSelection?.id);
  const bgName = background?.name ?? 'background';
  const className = getClass(input.classId)?.name ?? 'class';
  const hasVersatile = preview.species?.id === 'human' && typeof preview.species.versatileFeat === 'string';
  const featLabel = (id: string | undefined, where: string) => `your ${(id && getFeat(id)?.name) || 'Origin'} feat picks (${where})`;

  let toolProficiency = input.toolProficiency;
  let originPicks = input.originPicks;
  let versatilePicks = input.versatilePicks;
  let features = input.features;
  let chosenLanguages = input.chosenLanguages;
  let grantedLanguages = input.grantedLanguages;
  let spellPicks = input.spellPicks;

  // ── Tools ──
  {
    const fixed = proficienciesAlreadyGranted(preview, 'tool', ALL_TOOL_SOURCES);
    // A background with a fixed tool: it is a grant, not a pick.
    const bgFixed = background && !background.tool.category ? backgroundToolName(background, background.tool.id) : undefined;
    if (bgFixed && fixed[bgFixed.toLowerCase()] === undefined) fixed[bgFixed.toLowerCase()] = `your ${bgName} background`;
    const classPickIds = (key: ClassChoiceKey) => input.features.classChoices?.[key] ?? [];
    const groups: PickGroup[] = [
      ...fixedGroups(fixed, 'fixed-tool'),
      {
        id: 'background-tool',
        label: `your ${bgName} background`,
        items: background?.tool.category && toolProficiency ? [toolProficiency] : [],
      },
      ...CLASS_TOOL_KEYS.map((key) => ({
        id: `class-choice:${key}`,
        label: `your ${className} tool pick`,
        items: classPickIds(key).map((id) => toolNameForOption(id) ?? id),
      })),
      { id: 'background-feat', label: featLabel(background?.originFeatId, 'background'), items: originPicks.tools },
      {
        id: 'versatile-feat',
        label: featLabel(preview.species?.versatileFeat, 'Versatile'),
        items: hasVersatile ? versatilePicks.tools : [],
      },
    ];
    const r = findDuplicatePicks('tool', groups);
    removed.push(...r.removed);
    if (r.removed.length > 0) {
      if (r.kept['background-tool'].length === 0 && toolProficiency && background?.tool.category) toolProficiency = '';
      if (!same(r.kept['background-feat'], originPicks.tools)) originPicks = { ...originPicks, tools: [...r.kept['background-feat']] };
      if (hasVersatile && !same(r.kept['versatile-feat'], versatilePicks.tools)) {
        versatilePicks = { ...versatilePicks, tools: [...r.kept['versatile-feat']] };
      }
      for (const key of CLASS_TOOL_KEYS) {
        const keptNames = r.kept[`class-choice:${key}`];
        const ids = classPickIds(key);
        const keptIds = ids.filter((id) => keptNames.includes(toolNameForOption(id) ?? id));
        if (keptIds.length !== ids.length) {
          const choices = { ...(features.classChoices ?? {}) };
          if (keptIds.length > 0) choices[key] = keptIds;
          else delete choices[key];
          features = { ...features, classChoices: choices };
        }
      }
    }
  }

  // ── Skills picked for an Origin feat (class and species skills: see skill-picks.ts) ──
  {
    const species: string[] = [];
    for (const field of ['keenSensesSkill', 'skillfulSkill']) if (input.speciesChoices[field]) species.push(input.speciesChoices[field]);
    const groups: PickGroup[] = [
      { id: 'background', label: `your ${bgName} background`, items: background?.skills ?? [], fixed: true, name: skillNameOf },
      { id: 'species', label: 'your species skill', items: species, fixed: true },
      { id: 'class', label: 'your class skill picks', items: input.skillChoices, fixed: true },
      { id: 'background-feat', label: featLabel(background?.originFeatId, 'background'), items: originPicks.skills, name: skillNameOf },
      { id: 'versatile-feat', label: featLabel(preview.species?.versatileFeat, 'Versatile'), items: hasVersatile ? versatilePicks.skills : [], name: skillNameOf },
    ];
    const r = findDuplicatePicks('skill', groups);
    removed.push(...r.removed);
    if (!same(r.kept['background-feat'], originPicks.skills)) originPicks = { ...originPicks, skills: [...r.kept['background-feat']] as SkillId[] };
    if (hasVersatile && !same(r.kept['versatile-feat'], versatilePicks.skills)) {
      versatilePicks = { ...versatilePicks, skills: [...r.kept['versatile-feat']] as SkillId[] };
    }
  }

  // ── Languages ──
  {
    const fixed = proficienciesAlreadyGranted(preview, 'language', ['creation-languages', 'feature-languages']);
    const groups: PickGroup[] = [
      ...fixedGroups(fixed, 'fixed-language'),
      { id: 'creation-languages', label: 'your two chosen languages', items: chosenLanguages, name: languageNameOf },
      { id: 'feature-languages', label: 'your class feature language picks', items: grantedLanguages, name: languageNameOf },
    ];
    const r = findDuplicatePicks('language', groups);
    removed.push(...r.removed);
    if (!same(r.kept['creation-languages'], chosenLanguages)) chosenLanguages = [...r.kept['creation-languages']];
    if (!same(r.kept['feature-languages'], grantedLanguages)) grantedLanguages = [...r.kept['feature-languages']];
  }

  // ── Spells ──
  {
    const fixed = proficienciesAlreadyGranted(preview, 'spell', [
      `class-spells:${input.classId}`,
      'background-feat',
      'versatile-feat',
      'pact-tome',
    ]);
    const pools = startingSpellPools(input.classId);
    const locked = [...(pools?.required ?? []), ...(pools?.alwaysPrepared ?? [])];
    const spellOf = (id: string) => getSpell(id)?.name ?? id;
    const mi = (p: OriginPicks) => [...(p.spells?.cantrips ?? []), ...(p.spells?.level1 ?? [])];
    const classItems = [
      ...new Set([...(spellPicks.cantrips ?? []), ...(spellPicks.spellbook ?? []), ...(spellPicks.prepared ?? [])]),
    ].filter((id) => !locked.includes(id as SpellId));
    const tome = [...(spellPicks.pactTome?.cantrips ?? []), ...(spellPicks.pactTome?.rituals ?? [])];
    const groups: PickGroup[] = [
      ...fixedGroups(fixed, 'fixed-spell'),
      { id: 'class-locked', label: `your ${className} features`, items: locked, fixed: true },
      { id: 'background-feat', label: featLabel(background?.originFeatId, 'background'), items: mi(originPicks), name: spellOf },
      { id: 'versatile-feat', label: featLabel(preview.species?.versatileFeat, 'Versatile'), items: hasVersatile ? mi(versatilePicks) : [], name: spellOf },
      { id: 'class-spells', label: `your ${className} spells`, items: classItems, name: spellOf },
      { id: 'pact-tome', label: 'your Pact of the Tome picks', items: tome, name: spellOf },
    ];
    const r = findDuplicatePicks('spell', groups);
    removed.push(...r.removed);
    if (r.removed.length > 0) {
      const dropMi = (p: OriginPicks, kept: readonly string[]): OriginPicks => {
        if (!p.spells) return p;
        const cantrips = p.spells.cantrips.filter((id) => kept.includes(id));
        const level1 = p.spells.level1.filter((id) => kept.includes(id));
        return cantrips.length === p.spells.cantrips.length && level1.length === p.spells.level1.length
          ? p
          : { ...p, spells: { ...p.spells, cantrips, level1 } };
      };
      originPicks = dropMi(originPicks, r.kept['background-feat']);
      if (hasVersatile) versatilePicks = dropMi(versatilePicks, r.kept['versatile-feat']);
      const keptClass = new Set(r.kept['class-spells']);
      const keepClass = (ids: readonly SpellId[] | undefined) => (ids ?? []).filter((id) => locked.includes(id) || keptClass.has(id));
      const keptTome = new Set(r.kept['pact-tome']);
      const nextPicks: WizardSpellPicks = { ...spellPicks };
      for (const key of ['cantrips', 'spellbook', 'prepared'] as const) {
        if (spellPicks[key]) nextPicks[key] = keepClass(spellPicks[key]);
      }
      if (spellPicks.pactTome) {
        nextPicks.pactTome = {
          ...spellPicks.pactTome,
          cantrips: (spellPicks.pactTome.cantrips ?? []).filter((id) => keptTome.has(id)),
          rituals: (spellPicks.pactTome.rituals ?? []).filter((id) => keptTome.has(id)),
        };
      }
      spellPicks = nextPicks;
    }
  }

  // Nothing removed, or nothing that the wizard state can drop (which would loop the caller).
  const changed =
    toolProficiency !== input.toolProficiency ||
    originPicks !== input.originPicks ||
    versatilePicks !== input.versatilePicks ||
    features !== input.features ||
    chosenLanguages !== input.chosenLanguages ||
    grantedLanguages !== input.grantedLanguages ||
    spellPicks !== input.spellPicks;
  if (removed.length === 0 || !changed) return undefined;
  return { toolProficiency, originPicks, versatilePicks, features, chosenLanguages, grantedLanguages, spellPicks, removed };
}
