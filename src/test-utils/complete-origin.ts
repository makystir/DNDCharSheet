import type { Character } from '../types/character';

/**
 * A complete origin for a test character: a species, the two creation languages and a Criminal background with its
 * +2/+1 ability split (Alert, Thieves' Tools and its two skills need no further pick). Spread it into a fixture so the
 * foundations and origin items of the completeness model (G-01, G-03) are not owed and a test sees only what it builds.
 */
export const COMPLETE_ORIGIN: Pick<Character, 'species' | 'languages' | 'backgroundSelection'> = {
  species: { id: 'dwarf' },
  languages: { chosen: ['Dwarvish', 'Elvish'] },
  backgroundSelection: {
    id: 'criminal',
    abilities: [
      { ability: 'dex', amount: 2 },
      { ability: 'con', amount: 1 },
    ],
    equipmentChoice: 'B',
  },
};
