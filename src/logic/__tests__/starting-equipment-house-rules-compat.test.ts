import { describe, it, expect } from 'vitest';
import { validateSharedPayload } from '../share-validate';
import { BLANK_CHARACTER, CURRENT_VERSION } from '../../types/character';
import type { Character } from '../../types/character';

/**
 * The starting-equipment house rules add two optional HouseRules fields (mergeStartingDuplicates,
 * sellBackStartingEquipment). Older saves have neither and must load unchanged; newer saves keep them.
 */
const char = (houseRules?: Character['houseRules']): Character => ({
  ...structuredClone(BLANK_CHARACTER),
  _v: CURRENT_VERSION,
  id: 'x',
  name: 'Tess',
  ...(houseRules ? { houseRules } : {}),
});

describe('starting equipment house rules: saved data compatibility', () => {
  it('an old save without the fields still validates and gains nothing', () => {
    const result = validateSharedPayload(JSON.stringify(char({ variantEncumbrance: true })));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.character.houseRules?.mergeStartingDuplicates).toBeUndefined();
      expect(result.character.houseRules?.sellBackStartingEquipment).toBeUndefined();
    }
  });

  it('a new save keeps both fields through a share payload', () => {
    const result = validateSharedPayload(JSON.stringify(char({ mergeStartingDuplicates: true, sellBackStartingEquipment: true })));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.character.houseRules).toMatchObject({ mergeStartingDuplicates: true, sellBackStartingEquipment: true });
    }
  });
});
