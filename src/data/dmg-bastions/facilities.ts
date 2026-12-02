/**
 * Bastion facilities (DMG 2024 chapter 8). Structured fields only: the names, levels, prerequisites, space,
 * hirelings and order of each special facility, with the printed page of its description. The description text and
 * the options it lists are not copied here: read them in the book at the page given.
 *
 * Levels, prerequisites and orders are from the "Special Facilities" table (printed p.337, read from the page image;
 * the Markdown text shows "B", "W" and "v7" for 13 and 17). Space and hirelings are from each facility's own
 * stat line.
 */
export type FacilitySpace = 'cramped' | 'roomy' | 'vast';
export type BastionOrderId = 'craft' | 'empower' | 'harvest' | 'maintain' | 'recruit' | 'research' | 'trade';
export interface SpecialFacility {
  id: string;
  name: string;
  /** Character level needed (5, 9, 13 or 17). */
  level: 5 | 9 | 13 | 17;
  /** The printed prerequisite, or null for "None". */
  prerequisite: string | null;
  /** True when the table marks the prerequisite "None*" (certain orders have additional prerequisites). */
  orderPrerequisites?: boolean;
  space: FacilitySpace;
  /** Number of hirelings as printed; the War Room prints "2+ (see below)". */
  hirelings: string;
  /** The order the Special Facilities table lists for it. */
  order: BastionOrderId;
  /** Printed page of the facility's description. */
  page: number;
}
const ARCANE = 'Ability to use an Arcane Focus or a tool as a Spellcasting Focus';
const HOLY = 'Ability to use a Holy Symbol or Druidic Focus as a Spellcasting Focus';
export const SPECIAL_FACILITIES_TABLE_PAGE = 337;
export const SPECIAL_FACILITIES: readonly SpecialFacility[] = [
  { id: 'arcane-study', name: 'Arcane Study', level: 5, prerequisite: ARCANE, space: 'roomy', hirelings: '1', order: 'craft', page: 336 },
  { id: 'armory', name: 'Armory', level: 5, prerequisite: null, space: 'roomy', hirelings: '1', order: 'trade', page: 339 },
  { id: 'barrack', name: 'Barrack', level: 5, prerequisite: null, space: 'roomy', hirelings: '1', order: 'recruit', page: 339 },
  { id: 'garden', name: 'Garden', level: 5, prerequisite: null, space: 'roomy', hirelings: '1', order: 'harvest', page: 340 },
  { id: 'library', name: 'Library', level: 5, prerequisite: null, space: 'roomy', hirelings: '1', order: 'research', page: 342 },
  { id: 'sanctuary', name: 'Sanctuary', level: 5, prerequisite: HOLY, space: 'roomy', hirelings: '1', order: 'craft', page: 345 },
  { id: 'smithy', name: 'Smithy', level: 5, prerequisite: null, space: 'roomy', hirelings: '2', order: 'craft', page: 347 },
  { id: 'storehouse', name: 'Storehouse', level: 5, prerequisite: null, space: 'roomy', hirelings: '1', order: 'trade', page: 347 },
  { id: 'workshop', name: 'Workshop', level: 5, prerequisite: null, space: 'roomy', hirelings: '3', order: 'craft', page: 349 },
  { id: 'gaming-hall', name: 'Gaming Hall', level: 9, prerequisite: null, space: 'vast', hirelings: '4', order: 'trade', page: 340 },
  { id: 'greenhouse', name: 'Greenhouse', level: 9, prerequisite: null, space: 'roomy', hirelings: '1', order: 'harvest', page: 341 },
  { id: 'laboratory', name: 'Laboratory', level: 9, prerequisite: null, orderPrerequisites: true, space: 'roomy', hirelings: '1', order: 'craft', page: 342 },
  { id: 'sacristy', name: 'Sacristy', level: 9, prerequisite: HOLY, space: 'roomy', hirelings: '1', order: 'craft', page: 344 },
  { id: 'scriptorium', name: 'Scriptorium', level: 9, prerequisite: null, orderPrerequisites: true, space: 'roomy', hirelings: '1', order: 'craft', page: 346 },
  { id: 'stable', name: 'Stable', level: 9, prerequisite: null, space: 'roomy', hirelings: '1', order: 'trade', page: 347 },
  { id: 'teleportation-circle', name: 'Teleportation Circle', level: 9, prerequisite: null, space: 'roomy', hirelings: '1', order: 'recruit', page: 347 },
  { id: 'theater', name: 'Theater', level: 9, prerequisite: null, space: 'vast', hirelings: '4', order: 'empower', page: 348 },
  { id: 'training-area', name: 'Training Area', level: 9, prerequisite: null, space: 'vast', hirelings: '4', order: 'empower', page: 348 },
  { id: 'trophy-room', name: 'Trophy Room', level: 9, prerequisite: null, space: 'roomy', hirelings: '1', order: 'research', page: 349 },
  { id: 'archive', name: 'Archive', level: 13, prerequisite: null, space: 'roomy', hirelings: '1', order: 'research', page: 338 },
  { id: 'meditation-chamber', name: 'Meditation Chamber', level: 13, prerequisite: null, space: 'cramped', hirelings: '1', order: 'empower', page: 342 },
  { id: 'menagerie', name: 'Menagerie', level: 13, prerequisite: null, space: 'vast', hirelings: '2', order: 'recruit', page: 343 },
  { id: 'observatory', name: 'Observatory', level: 13, prerequisite: 'Ability to use a Spellcasting Focus', space: 'roomy', hirelings: '1', order: 'empower', page: 343 },
  { id: 'pub', name: 'Pub', level: 13, prerequisite: null, space: 'roomy', hirelings: '1', order: 'research', page: 344 },
  { id: 'reliquary', name: 'Reliquary', level: 13, prerequisite: HOLY, space: 'cramped', hirelings: '1', order: 'harvest', page: 344 },
  { id: 'demiplane', name: 'Demiplane', level: 17, prerequisite: ARCANE, space: 'vast', hirelings: '1', order: 'empower', page: 340 },
  { id: 'guildhall', name: 'Guildhall', level: 17, prerequisite: 'Expertise in a skill', space: 'vast', hirelings: '1', order: 'recruit', page: 341 },
  { id: 'sanctum', name: 'Sanctum', level: 17, prerequisite: HOLY, space: 'roomy', hirelings: '4', order: 'empower', page: 346 },
  {
    id: 'war-room',
    name: 'War Room',
    level: 17,
    prerequisite: 'Fighting Style feature or Unarmored Defense feature',
    space: 'vast',
    hirelings: '2+ (see below)',
    order: 'recruit',
    page: 349,
  },
];
export function specialFacilityById(id: string): SpecialFacility | undefined {
  return SPECIAL_FACILITIES.find((f) => f.id === id);
}
/** Facility Space table (DMG 2024 p.335): maximum area in 5-foot squares. */
export const FACILITY_SPACE: Record<FacilitySpace, { label: string; squares: number }> = {
  cramped: { label: 'Cramped', squares: 4 },
  roomy: { label: 'Roomy', squares: 16 },
  vast: { label: 'Vast', squares: 36 },
};
/** Basic facilities (DMG 2024 p.335). They have no game effects. */
export const BASIC_FACILITIES = ['Bedroom', 'Courtyard', 'Dining Room', 'Kitchen', 'Parlor', 'Storage'] as const;
/** Adding Basic Facilities table (DMG 2024 p.335). */
export const ADD_BASIC_FACILITY: Record<FacilitySpace, { gp: number; days: number }> = {
  cramped: { gp: 500, days: 20 },
  roomy: { gp: 1000, days: 45 },
  vast: { gp: 3000, days: 125 },
};
/** Enlarging Basic Facilities table (DMG 2024 p.335). */
export const ENLARGE_BASIC_FACILITY: readonly { from: FacilitySpace; to: FacilitySpace; gp: number; days: number }[] = [
  { from: 'cramped', to: 'roomy', gp: 500, days: 25 },
  { from: 'roomy', to: 'vast', gp: 2000, days: 80 },
];
/**
 * Special Facility Acquisition table (DMG 2024 p.335): the total number of special facilities at each level
 * threshold. A character below level 5 has none (Bastions are gained at level 5, p.333).
 */
export const SPECIAL_FACILITY_ACQUISITION: readonly { level: number; total: number }[] = [
  { level: 5, total: 2 },
  { level: 9, total: 4 },
  { level: 13, total: 5 },
  { level: 17, total: 6 },
];
