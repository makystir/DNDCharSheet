import type { CompletenessFix } from '../../logic/completeness';
import { formatHash } from '../../logic/hash-route';

/**
 * Where an open completeness item is fixed, as a link: the hash and the words of the
 * "Choose on ..." link. Shared by the Overview card and the Level Up Choices Pending card
 * so the two name the same place the same way.
 */
export function fixLink(fix: CompletenessFix): { href: string; text: string } {
  switch (fix.page) {
    case 'spells':
      return { href: formatHash('spells', 'prepared'), text: 'Choose on Spells' };
    case 'inventory':
      return { href: formatHash('inventory'), text: 'Open Inventory' };
    case 'companions':
      return { href: formatHash('companions', 'creatures'), text: 'Add on Companions' };
    case 'character':
      return fix.subTab === 'build'
        ? { href: formatHash('character', 'build'), text: 'Choose on Class & Features' }
        : { href: formatHash('character', 'identity'), text: 'Choose in Personal details' };
    default:
      return { href: formatHash('advancement'), text: 'Choose on Level Up' };
  }
}
