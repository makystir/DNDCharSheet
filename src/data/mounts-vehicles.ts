/**
 * Mounts, tack, harness, drawn vehicles and large vehicles for the equipment catalog (backlog item B1).
 * PHB 2024 chapter 6 "Mounts and Vehicles" (printed pp. 229-230): the "Mounts and Other Animals", "Tack, Harness, and Drawn
 * Vehicles" and "Airborne and Waterborne Vehicles" tables. Every value was read from the page images of the PHB PDF,
 * not from the OCR text (which damages "so" for 50 HP, drops dashes and blanks). Not catalogued because they are not
 * priced items: "Stabling per day" (5 SP, a service) and Barding (armour at four times the cost and twice the weight,
 * bought from the Armor table). Animals have a carrying capacity, not a weight, so weightLb is 0.
 */
import type { EquipmentData } from './equipment';

const MOUNTS = 'PHB 2024 "Mounts and Other Animals" table (p. 229)';
const TACK = 'PHB 2024 "Tack, Harness, and Drawn Vehicles" table (p. 230)';
const SHIPS = 'PHB 2024 "Airborne and Waterborne Vehicles" table (p. 230)';

export const MOUNT_VEHICLE_ENTRIES: Record<string, EquipmentData> = {
  'camel': { id: 'camel', name: 'Camel', kind: 'gear', weightLb: 0, costGp: 50, description: 'Carries up to 450 lb.', source: MOUNTS },
  'elephant': { id: 'elephant', name: 'Elephant', kind: 'gear', weightLb: 0, costGp: 200, description: 'Carries up to 1,320 lb.', source: MOUNTS },
  'draft-horse': { id: 'draft-horse', name: 'Horse, Draft', kind: 'gear', weightLb: 0, costGp: 50, description: 'Carries up to 540 lb.', source: MOUNTS },
  'riding-horse': { id: 'riding-horse', name: 'Horse, Riding', kind: 'gear', weightLb: 0, costGp: 75, description: 'Carries up to 480 lb.', source: MOUNTS },
  'mastiff': { id: 'mastiff', name: 'Mastiff', kind: 'gear', weightLb: 0, costGp: 25, description: 'Carries up to 195 lb.', source: MOUNTS },
  'mule': { id: 'mule', name: 'Mule', kind: 'gear', weightLb: 0, costGp: 8, description: 'Carries up to 420 lb.', source: MOUNTS },
  'pony': { id: 'pony', name: 'Pony', kind: 'gear', weightLb: 0, costGp: 30, description: 'Carries up to 225 lb.', source: MOUNTS },
  'warhorse': { id: 'warhorse', name: 'Warhorse', kind: 'gear', weightLb: 0, costGp: 400, description: 'Carries up to 540 lb.', source: MOUNTS },
  'carriage': { id: 'carriage', name: 'Carriage', kind: 'gear', weightLb: 600, costGp: 100, description: 'A drawn vehicle.', source: TACK },
  'cart': { id: 'cart', name: 'Cart', kind: 'gear', weightLb: 200, costGp: 15, description: 'A drawn vehicle.', source: TACK },
  'chariot': { id: 'chariot', name: 'Chariot', kind: 'gear', weightLb: 100, costGp: 250, description: 'A drawn vehicle.', source: TACK },
  'feed-per-day': { id: 'feed-per-day', name: 'Feed per day', kind: 'gear', weightLb: 10, costGp: 0.05, description: 'One day of feed for a mount (5 CP).', source: TACK },
  'saddle-exotic': { id: 'saddle-exotic', name: 'Saddle, Exotic', kind: 'gear', weightLb: 40, costGp: 60, description: 'Required for riding an aquatic or a flying mount. Comes with a bit, bridle, reins and other equipment needed to use it.', source: TACK },
  'saddle-military': { id: 'saddle-military', name: 'Saddle, Military', kind: 'gear', weightLb: 30, costGp: 20, description: 'Advantage on any ability check you make to remain mounted. Comes with a bit, bridle, reins and other equipment needed to use it.', source: TACK },
  'saddle-riding': { id: 'saddle-riding', name: 'Saddle, Riding', kind: 'gear', weightLb: 25, costGp: 10, description: 'Comes with a bit, bridle, reins and other equipment needed to use it.', source: TACK },
  'sled': { id: 'sled', name: 'Sled', kind: 'gear', weightLb: 300, costGp: 20, description: 'A drawn vehicle.', source: TACK },
  'wagon': { id: 'wagon', name: 'Wagon', kind: 'gear', weightLb: 400, costGp: 35, description: 'A drawn vehicle.', source: TACK },
  'airship': { id: 'airship', name: 'Airship', kind: 'gear', weightLb: 0, costGp: 40000, description: 'Speed 8 mph, crew 10, passengers 20, cargo 1 tons, AC 13, HP 300, no damage threshold.', source: SHIPS },
  'galley': { id: 'galley', name: 'Galley', kind: 'gear', weightLb: 0, costGp: 30000, description: 'Speed 4 mph, crew 80, no passenger figure, cargo 150 tons, AC 15, HP 500, damage threshold 20.', source: SHIPS },
  'keelboat': { id: 'keelboat', name: 'Keelboat', kind: 'gear', weightLb: 0, costGp: 3000, description: 'Speed 1 mph, crew 1, passengers 6, cargo 1/2 tons, AC 15, HP 100, damage threshold 10.', source: SHIPS },
  'longship': { id: 'longship', name: 'Longship', kind: 'gear', weightLb: 0, costGp: 10000, description: 'Speed 3 mph, crew 40, passengers 150, cargo 10 tons, AC 15, HP 300, damage threshold 15.', source: SHIPS },
  'rowboat': { id: 'rowboat', name: 'Rowboat', kind: 'gear', weightLb: 100, costGp: 50, description: 'Speed 1 1/2 mph, crew 1, passengers 3, no cargo figure, AC 11, HP 50, no damage threshold.', source: SHIPS },
  'sailing-ship': { id: 'sailing-ship', name: 'Sailing Ship', kind: 'gear', weightLb: 0, costGp: 10000, description: 'Speed 2 mph, crew 20, passengers 20, cargo 100 tons, AC 15, HP 300, damage threshold 15.', source: SHIPS },
  'warship': { id: 'warship', name: 'Warship', kind: 'gear', weightLb: 0, costGp: 25000, description: 'Speed 2 1/2 mph, crew 60, passengers 60, cargo 200 tons, AC 15, HP 500, damage threshold 20.', source: SHIPS },
};
