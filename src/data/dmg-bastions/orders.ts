/**
 * Bastion orders (DMG 2024 chapter 8, "Orders", printed p.336). Text read from the book; the Markdown copy of this
 * list is out of order (two entries are split around a page-layout break).
 */
import type { BastionOrderId } from './facilities';
export interface BastionOrder {
  id: BastionOrderId;
  name: string;
  text: string;
}
export const BASTION_ORDERS: readonly BastionOrder[] = [
  {
    id: 'craft',
    name: 'Craft',
    text: "Hirelings in the special facility craft an item that can be made in that facility. During the time required to craft an item, the facility can't be used to craft anything else, even if a special ability allows the facility to carry out two orders at once. The hirelings have proficiencies with Artisan's Tools as specified in the facility's description.",
  },
  { id: 'empower', name: 'Empower', text: 'The special facility confers a temporary empowerment to you or someone else.' },
  {
    id: 'harvest',
    name: 'Harvest',
    text: "Hirelings gather a resource produced in the special facility. During the time required to harvest a resource, the facility can't be used to harvest anything else, even if a special ability allows the facility to carry out two orders at once.",
  },
  {
    id: 'maintain',
    name: 'Maintain',
    text: "All the Bastion's hirelings focus on maintaining the Bastion rather than executing orders in special facilities. Issuing this order prohibits other orders from being issued to the Bastion on the current Bastion turn. Each time the Maintain order is issued, the DM rolls once on the Bastion Events table at the end of this chapter. Bastion events are resolved before the next Bastion turn.",
  },
  {
    id: 'recruit',
    name: 'Recruit',
    text: "Hirelings recruit creatures to the Bastion. These creatures might include one or more Bastion Defenders, whose main purpose is to defend the Bastion if it is attacked (see \"Bastion Events\" at the end of this chapter). The Bastion generates enough income to provide for the needs of its Bastion Defenders.",
  },
  { id: 'research', name: 'Research', text: 'Hirelings in the special facility gather information.' },
  { id: 'trade', name: 'Trade', text: 'Hirelings buy and sell goods or services stored or produced in this special facility.' },
];
export function orderById(id: string): BastionOrder | undefined {
  return BASTION_ORDERS.find((o) => o.id === id);
}
