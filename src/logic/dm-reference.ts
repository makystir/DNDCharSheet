/**
 * DMG reference shelf logic: search, copy text and the "hazard" combatant for the Hazards and Traps references
 * (DMG 2024 ch. 3, "Hazards" pp.76-79 and "Traps" pp.100-103). The data is static (src/data/dmg-hazards.ts,
 * dmg-traps.ts), so nothing here is saved in DM data except the combatant or note a button creates.
 */
import type { DmData } from '../types/dm';
import type { DmgHazard, HazardSeverity } from '../data/dmg-hazards';
import type { DmgTrap } from '../data/dmg-traps';
import type { DmgContagion, DmgEnvironmentalEffect, DmgPoison, PoisonType } from '../data/dmg-reference';
import { activeCampaign } from './dm-campaign';
import { activeEncounter, addCombatants, createEncounter, customCombatant, openEncounter, saveEncounter } from './dm-encounter';

export type SeverityFilter = HazardSeverity | '';

const SEVERITY_LABEL: Record<HazardSeverity, string> = { nuisance: 'Nuisance', deadly: 'Deadly' };

/** "Deadly Hazard (Levels 5-10)"-style band line, as printed under each name. */
export function bandsLabel(kind: 'Hazard' | 'Trap', bands: DmgHazard['bands']): string {
  return bands.map((b) => `${SEVERITY_LABEL[b.severity]} ${kind} (Levels ${b.levels})`).join('; ');
}

function matches(
  entry: { name: string; text: string[]; bands: DmgHazard['bands'] },
  query: string,
  severity: SeverityFilter,
): boolean {
  if (severity && !entry.bands.some((b) => b.severity === severity)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return entry.name.toLowerCase().includes(q) || entry.text.some((t) => t.toLowerCase().includes(q));
}

export function filterHazards(list: readonly DmgHazard[], query: string, severity: SeverityFilter): DmgHazard[] {
  return list.filter((h) => matches(h, query, severity));
}

export function filterTraps(list: readonly DmgTrap[], query: string, severity: SeverityFilter): DmgTrap[] {
  return list.filter((t) => matches(t, query, severity));
}

function tableText(scale: { caption: string; headers: string[]; rows: string[][] }): string[] {
  return [scale.caption, scale.headers.join(' | '), ...scale.rows.map((r) => r.join(' | '))];
}

export function hazardText(h: DmgHazard): string {
  const lines = [h.name, bandsLabel('Hazard', h.bands), ...h.text];
  if (h.scaleText) lines.push('At Higher Levels. ' + h.scaleText);
  if (h.scale) lines.push(...tableText(h.scale));
  return lines.join('\n');
}

export function trapText(t: DmgTrap): string {
  const lines = [t.name, bandsLabel('Trap', t.bands), 'Trigger: ' + t.trigger, 'Duration: ' + t.duration, ...t.text];
  for (const p of t.parts) lines.push(p.heading + '. ' + p.text);
  if (t.scaleText) lines.push('At Higher Levels. ' + t.scaleText);
  if (t.scale) lines.push(...tableText(t.scale));
  return lines.join('\n');
}

export type AddHazardResult =
  | { ok: true; data: DmData; encounterName: string; encounterCreated: boolean }
  | { ok: false; reason: 'no-encounter' }
  | { ok: false; reason: 'error'; error: string };

/**
 * Add a hazard or trap to the open encounter as a "hazard" combatant so it can hold an Initiative count.
 * It is a Custom combatant with 1 HP and no XP; the printed rules stay on the reference page. An encounter that has
 * ended counts as not open. Nothing changes unless it succeeds.
 */
export function addHazardToEncounter(
  data: DmData,
  entry: { name: string },
  kind: 'Hazard' | 'Trap',
  ids: { combatant: string; encounter: string },
  now: number,
  createIfNone: boolean,
): AddHazardResult {
  const campaign = activeCampaign(data);
  if (!campaign) return { ok: false, reason: 'error', error: 'Create a campaign first.' };
  const open = activeEncounter(campaign);
  const usable = open && open.status !== 'ended' ? open : undefined;
  if (!usable && !createIfNone) return { ok: false, reason: 'no-encounter' };
  const combatant = {
    ...customCombatant(ids.combatant, { name: entry.name, ac: 0, hpMax: 1, initiativeMod: 0, xp: 0 }),
    sourceLabel: kind === 'Trap' ? 'Trap (DMG 2024 ch. 3)' : 'Hazard (DMG 2024 ch. 3)',
  };
  const target = usable ?? createEncounter(ids.encounter, '', now);
  const next = addCombatants(target, [combatant], data.customMonsters);
  if (next.combatants.length === target.combatants.length) {
    return { ok: false, reason: 'error', error: `${target.name} is full, so ${entry.name} was not added.` };
  }
  let result = saveEncounter(data, campaign.id, next, now);
  if (!usable) result = openEncounter(result, campaign.id, target.id);
  return { ok: true, data: result, encounterName: target.name, encounterCreated: !usable };
}

// ---- Poisons, contagions, environmental effects (data: src/data/dmg-reference.ts) ----

const hasQuery = (query: string, ...fields: string[]) => {
  const q = query.trim().toLowerCase();
  return !q || fields.some((f) => f.toLowerCase().includes(q));
};

export type PoisonTypeFilter = PoisonType | '';

export function filterPoisons(list: readonly DmgPoison[], query: string, type: PoisonTypeFilter): DmgPoison[] {
  return list.filter((p) => (!type || p.type === type) && hasQuery(query, p.name, p.text));
}

/** "150 GP" style price as printed, with thousands separators. */
export function priceLabel(gp: number): string {
  return `${gp.toLocaleString('en-US')} GP`;
}

export function poisonText(p: DmgPoison): string {
  return `${p.name} (${priceLabel(p.priceGp)})\n${p.type} Poison\n${p.text}`;
}

export function filterContagions(list: readonly DmgContagion[], query: string): DmgContagion[] {
  return list.filter((c) => hasQuery(query, c.name, ...c.text));
}

export function contagionText(c: DmgContagion): string {
  return [c.name, 'Magical Contagion', ...c.text].join('\n');
}

export function filterEnvironment(list: readonly DmgEnvironmentalEffect[], query: string): DmgEnvironmentalEffect[] {
  return list.filter((e) => hasQuery(query, e.name, ...e.text));
}

export function environmentText(e: DmgEnvironmentalEffect): string {
  return [e.name, ...e.text].join('\n');
}
