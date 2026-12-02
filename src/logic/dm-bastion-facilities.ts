/**
 * Bastion facility rules (DMG 2024 chapter 8, "Basic Facilities", "Special Facilities", "Orders"). Pure helpers over
 * the catalog in `src/data/dmg-bastions/`; nothing here is invented.
 */
import type { DmBastion, DmBastionFacility } from '../types/dm';
import type { Breakdown } from './breakdown';
import {
  ADD_BASIC_FACILITY,
  BASIC_FACILITIES,
  SPECIAL_FACILITY_ACQUISITION,
  specialFacilityById,
} from '../data/dmg-bastions/facilities';
import type { BastionOrderId, FacilitySpace, SpecialFacility } from '../data/dmg-bastions/facilities';
import { BASTION_ORDERS } from '../data/dmg-bastions/orders';
/**
 * How many special facilities a Bastion has at a character level, with the book's steps as the breakdown: two at
 * level 5, two more at 9, one more at 13 and one more at 17 (DMG 2024 p.335, "Special Facilities" and the Special
 * Facility Acquisition table). Below level 5 a character has no Bastion yet (p.333, "Gaining a Bastion").
 */
export function specialFacilityAllowance(level: number): Breakdown {
  const components: Breakdown['components'] = [];
  let previous = 0;
  for (const step of SPECIAL_FACILITY_ACQUISITION) {
    const gained = level >= step.level ? step.total - previous : 0;
    components.push({ label: `Level ${step.level}${step.level === 5 ? ' (initial)' : ''}`, value: gained });
    previous = step.total;
  }
  return { total: components.reduce((s, c) => s + c.value, 0), components };
}
/** A special facility the owner's level is high enough for (the facility has a level; a prerequisite may also apply). */
export function levelAllows(facility: SpecialFacility, level: number): boolean {
  return level >= facility.level;
}
/** The record for a special facility chosen from the catalog. */
export function facilityFromCatalog(id: string, recordId: string): DmBastionFacility | undefined {
  const f = specialFacilityById(id);
  if (!f) return undefined;
  return { id: recordId, name: f.name, kind: 'special', catalogId: f.id, space: f.space, note: '' };
}
/** A basic facility of the given kind and space. */
export function basicFacility(name: (typeof BASIC_FACILITIES)[number], space: FacilitySpace, recordId: string): DmBastionFacility {
  return { id: recordId, name, kind: 'basic', space, note: '' };
}
/** The cost and time to add a basic facility (DMG 2024 p.335). The two starting basic facilities are free. */
export function addBasicFacilityCost(space: FacilitySpace): { gp: number; days: number } {
  return ADD_BASIC_FACILITY[space];
}
/** Special facilities in a Bastion, and how many its owner's level allows. */
export function specialFacilityCount(bastion: Pick<DmBastion, 'facilities' | 'level'>): { used: number; allowed: Breakdown } {
  return { used: bastion.facilities.filter((f) => f.kind === 'special').length, allowed: specialFacilityAllowance(bastion.level) };
}
/**
 * The orders a special facility can be given on a Bastion turn. A catalog facility takes the order the Special
 * Facilities table lists for it. A facility typed by the DM could be anything, so it offers every order except
 * Maintain (which is issued to the whole Bastion, p.336).
 */
export function ordersForFacility(facility: Pick<DmBastionFacility, 'catalogId' | 'kind'>): BastionOrderId[] {
  if (facility.kind !== 'special') return [];
  const catalog = facility.catalogId ? specialFacilityById(facility.catalogId) : undefined;
  if (catalog) return [catalog.order];
  return BASTION_ORDERS.filter((o) => o.id !== 'maintain').map((o) => o.id);
}
