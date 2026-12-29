/**
 * Travel tables, DMG 2024 chapter 2 "Running the Game": "Travel Terrain" and "Weather" (printed p.38), "Travel Pace"
 * (p.38-39). The pace distances are the Player's Handbook 2024 "Travel Pace" table. Values were read from the page
 * image because the scanned text is damaged (for example "606" is 6d6 and "1s" is 15).
 */
export type TravelPace = 'slow' | 'normal' | 'fast';

export interface TravelTerrain {
  id: string;
  name: string;
  /** Maximum pace; null for Waterborne (depends on the vehicle). */
  maxPace: TravelPace | null;
  /** Printed footnote marker text, when the pace has one. */
  paceNote?: string;
  encounterDistance: string;
  foragingDc: number;
  navigationDc: number;
  searchDc: number;
}

export const TRAVEL_SOURCE = 'DMG 2024, ch. 2 "Travel"';

const ARCTIC_NOTE = 'Appropriate equipment (such as skis) is necessary to keep up a Fast pace in Arctic terrain.';
export const WATERBORNE_NOTE = "Characters' rate of travel while waterborne depends on the vehicle carrying them; see \"Vehicles.\"";

export const TRAVEL_TERRAIN: readonly TravelTerrain[] = [
  { id: 'arctic', name: 'Arctic', maxPace: 'fast', paceNote: ARCTIC_NOTE, encounterDistance: '6d6 \u00d7 10 feet', foragingDc: 20, navigationDc: 10, searchDc: 10 },
  { id: 'coastal', name: 'Coastal', maxPace: 'normal', encounterDistance: '2d10 \u00d7 10 feet', foragingDc: 10, navigationDc: 5, searchDc: 15 },
  { id: 'desert', name: 'Desert', maxPace: 'normal', encounterDistance: '6d6 \u00d7 10 feet', foragingDc: 20, navigationDc: 10, searchDc: 10 },
  { id: 'forest', name: 'Forest', maxPace: 'normal', encounterDistance: '2d8 \u00d7 10 feet', foragingDc: 10, navigationDc: 15, searchDc: 15 },
  { id: 'grassland', name: 'Grassland', maxPace: 'fast', encounterDistance: '6d6 \u00d7 10 feet', foragingDc: 15, navigationDc: 5, searchDc: 15 },
  { id: 'hill', name: 'Hill', maxPace: 'normal', encounterDistance: '2d10 \u00d7 10 feet', foragingDc: 15, navigationDc: 10, searchDc: 15 },
  { id: 'mountain', name: 'Mountain', maxPace: 'slow', encounterDistance: '4d10 \u00d7 10 feet', foragingDc: 20, navigationDc: 15, searchDc: 20 },
  { id: 'swamp', name: 'Swamp', maxPace: 'slow', encounterDistance: '2d8 \u00d7 10 feet', foragingDc: 10, navigationDc: 15, searchDc: 20 },
  { id: 'underdark', name: 'Underdark', maxPace: 'normal', encounterDistance: '2d6 \u00d7 10 feet', foragingDc: 20, navigationDc: 10, searchDc: 20 },
  { id: 'urban', name: 'Urban', maxPace: 'normal', encounterDistance: '2d6 \u00d7 10 feet', foragingDc: 20, navigationDc: 15, searchDc: 15 },
  { id: 'waterborne', name: 'Waterborne', maxPace: null, paceNote: WATERBORNE_NOTE, encounterDistance: '6d6 \u00d7 10 feet', foragingDc: 15, navigationDc: 10, searchDc: 15 },
];

/** PHB 2024 "Travel Pace" table (printed p. 20): miles per hour. */
export const PACE_MPH: Record<TravelPace, number> = { fast: 4, normal: 3, slow: 2 };
/** PHB 2024 "Travel Pace" table: feet per minute. */
export const PACE_FEET_PER_MINUTE: Record<TravelPace, number> = { fast: 400, normal: 300, slow: 200 };
/** PHB 2024 "Travel Pace" table: miles per day as printed (Fast is 30, not 4 x 8 = 32, so these are not derived from miles per hour). */
export const PACE_MILES_PER_DAY: Record<TravelPace, number> = { fast: 30, normal: 24, slow: 18 };

export const PACE_LABEL: Record<TravelPace, string> = { slow: 'Slow', normal: 'Normal', fast: 'Fast' };

/** Game effect of each pace (PHB 2024 "Travel Pace"). */
export const PACE_EFFECT: Record<TravelPace, string> = {
  fast: "Disadvantage on a traveler's Wisdom (Perception or Survival) and Dexterity (Stealth) checks.",
  normal: "Disadvantage on Dexterity (Stealth) checks.",
  slow: 'Advantage on Wisdom (Perception or Survival) checks.',
};

/** Travel pace modifiers, DMG 2024 "Travel Pace". */
export const TRAVEL_PACE_RULES: readonly { heading: string; text: string }[] = [
  { heading: 'Good Roads', text: "The presence of a good road increases the group's maximum pace by one step (from Slow to Normal or from Normal to Fast)." },
  { heading: 'Slower Travelers', text: "The group must move at a Slow pace if any group member's Speed is reduced to half or less of normal." },
  { heading: 'Extended Travel', text: 'Characters can push themselves to travel for more than 8 hours per day, at the risk of tiring. At the end of each additional hour of travel beyond 8 hours, each character must succeed on a Constitution saving throw or gain 1 Exhaustion level. The DC is 10 plus 1 for each hour past 8 hours.' },
  { heading: 'Special Movement', text: 'If a party can travel at a high Speed for an extended time, as with a spell such as Wind Walk or a magic item such as a Carpet of Flying, translate the party\'s Speed into travel rates: Miles per hour = Speed \u00f7 10. Miles per day (Normal pace) = Miles per hour \u00d7 number of hours traveled (typically 8). Fast pace = Miles per day \u00d7 1\u2153 (round down). Slow pace = Miles per day \u00d7 2/3 (round down). If the characters are flying or their special movement allows them to ignore Difficult Terrain, they can move at a Fast pace regardless of the terrain.' },
  { heading: 'Vehicles', text: "Characters traveling in a vehicle use the vehicle's speed in miles per hour (as shown in chapter 6 of the Player's Handbook) to determine their rate of travel, and they don't choose a travel pace." },
];

export const JOURNEY_STEPS: readonly { heading: string; text: string }[] = [
  { heading: 'Step 1: Set the Pace', text: "Have the players choose their group's travel pace for the stage: Slow, Normal, or Fast. Based on the length of the stage (in miles) and the group's pace, determine how long this stage takes to complete." },
  { heading: 'Step 2: Narrate the Travel', text: 'Describe what happens as the characters complete this stage of their journey. Introduce and resolve any challenges.' },
  { heading: 'Step 3: Track Food and Water Consumption', text: 'Each creature in the party expends the appropriate amount of food and water for the length of the stage. If the party lacks enough food or water, the characters risk dehydration and malnutrition.' },
  { heading: 'Step 4: Track Progress', text: 'Track the party\'s progress at the end of the stage. You might mark their position on a map of the region and note the elapsed time on the Travel Planner.' },
];

export interface WeatherRow {
  from: number;
  to: number;
  text: string;
}

export const WEATHER_TEMPERATURE: readonly WeatherRow[] = [
  { from: 1, to: 14, text: 'Normal for the season' },
  { from: 15, to: 17, text: '1d4 \u00d7 10 degrees Fahrenheit colder' },
  { from: 18, to: 20, text: '1d4 \u00d7 10 degrees Fahrenheit hotter' },
];

export const WEATHER_WIND: readonly WeatherRow[] = [
  { from: 1, to: 12, text: 'None' },
  { from: 13, to: 17, text: 'Light' },
  { from: 18, to: 20, text: 'Strong' },
];

export const WEATHER_PRECIPITATION: readonly WeatherRow[] = [
  { from: 1, to: 12, text: 'None' },
  { from: 13, to: 17, text: 'Light rain or light snowfall' },
  { from: 18, to: 20, text: 'Heavy rain or heavy snowfall' },
];

export const WEATHER_NOTE =
  'During each stage of the journey, roll 1d20 three times to determine the temperature, the wind, and the precipitation, adjusting for the terrain and season as appropriate. Weather has no significant game effect most of the time; see "Environmental Effects" in chapter 3 for extreme weather.';
