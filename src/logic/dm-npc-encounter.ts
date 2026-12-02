import type { DmData } from '../types/dm';
import { activeCampaign } from './dm-campaign';
import { activeEncounter, addCombatants, createEncounter, openEncounter, saveEncounter } from './dm-encounter';
import { combatantFromNpc, libraryMonsters, notAddableMessage } from './dm-library';

export type AddNpcToEncounterResult =
  | { ok: true; data: DmData; encounterName: string; encounterCreated: boolean }
  /** `no-encounter`: nothing is open and creating one was not allowed; the caller can offer to create one. */
  | { ok: false; reason: 'no-encounter' }
  | { ok: false; reason: 'error'; error: string };

/**
 * Put a saved NPC note into the open encounter (or a new one, when `createIfNone` is set) with the
 * Library stat block `statBlockKey`. This is the same conversion as the Add combatants dialog's NPCs tab
 * (`combatantFromNpc`), so AC, HP, CR and XP are copied from the stat block exactly as there.
 * An encounter that has ended counts as not open. Nothing is returned changed unless it succeeds.
 */
export function addNpcToEncounter(
  data: DmData,
  note: { id: string; title: string },
  statBlockKey: string | undefined,
  ids: { combatant: string; encounter: string },
  now: number,
  createIfNone: boolean,
): AddNpcToEncounterResult {
  const campaign = activeCampaign(data);
  if (!campaign) return { ok: false, reason: 'error', error: 'Create a campaign first.' };
  const monster = statBlockKey ? libraryMonsters(data).find((m) => m.key === statBlockKey) : undefined;
  if (!monster) return { ok: false, reason: 'error', error: 'Pick a stat block for this NPC first.' };
  const combatant = combatantFromNpc(note, monster, ids.combatant);
  if (!combatant) return { ok: false, reason: 'error', error: notAddableMessage(monster.name) };

  const open = activeEncounter(campaign);
  const usable = open && open.status !== 'ended' ? open : undefined;
  if (usable?.combatants.some((c) => c.npcNoteId === note.id)) {
    return { ok: false, reason: 'error', error: `${note.title} is already in ${usable.name}.` };
  }
  if (!usable && !createIfNone) return { ok: false, reason: 'no-encounter' };

  const target = usable ?? createEncounter(ids.encounter, '', now);
  const next = addCombatants(target, [combatant], data.customMonsters);
  if (next.combatants.length === target.combatants.length) {
    return { ok: false, reason: 'error', error: `${target.name} is full, so ${note.title} was not added.` };
  }
  let result = saveEncounter(data, campaign.id, next, now);
  if (!usable) result = openEncounter(result, campaign.id, target.id);
  return { ok: true, data: result, encounterName: target.name, encounterCreated: !usable };
}
