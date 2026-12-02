/**
 * What the players' table display shows: the Initiative order as an "open list" (DMG 2024 ch.2 "Tracking
 * Initiative", "Open List"): names in order, whose turn it is, who is next, and the round. Nothing the DM keeps
 * hidden goes in: no Hit Points, Armor Class, conditions, notes or statistics, no combatant the DM marked hidden
 * (the book: "you can hold off on adding monsters to the list until they take their first turns"), and no dead
 * combatant (it takes no turns). It is a view of the DM's own screen; there is no sync to other devices.
 */
import type { DmEncounter } from '../types/dm';
import { isOut } from './dm-encounter';

export interface TableOrderEntry {
  id: string;
  name: string;
  active: boolean;
  next: boolean;
}

export interface TableOrder {
  round: number;
  running: boolean;
  entries: TableOrderEntry[];
}

export function tableOrder(enc: DmEncounter): TableOrder {
  const shown = enc.combatants.filter((c) => !c.hiddenFromDisplay && !isOut(c));
  const running = enc.status === 'running';
  const activeIdx = running ? shown.findIndex((c) => c.id === enc.activeId) : -1;
  let nextId: string | null = null;
  if (running && shown.length > 1) {
    if (activeIdx >= 0) nextId = shown[(activeIdx + 1) % shown.length].id;
    else {
      // The active combatant is hidden: the next shown one after it in the full order.
      const fullIdx = enc.combatants.findIndex((c) => c.id === enc.activeId);
      const after = [...enc.combatants.slice(fullIdx + 1), ...enc.combatants.slice(0, Math.max(0, fullIdx))];
      nextId = after.find((c) => shown.some((s) => s.id === c.id))?.id ?? null;
    }
  }
  return {
    round: enc.round,
    running,
    entries: shown.map((c) => ({ id: c.id, name: c.name, active: running && c.id === enc.activeId, next: c.id === nextId })),
  };
}
