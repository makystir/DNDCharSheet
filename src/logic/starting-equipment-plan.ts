/**
 * Starting equipment plan: merging duplicates between the class set and the background set, selling
 * auto-configured items back, and the resulting starting purse. Pure logic, copper integers.
 *
 * RULES-COMPLIANCE NOTE (rules 1 and 4): PHB 2024 "Choose Starting Equipment" (Docs/PlayersHandbook.md
 * L1602-1606) gives the class set AND the background set in full, and says nothing about merging two
 * copies of an item or about trading starting gear for coins. Both behaviours here are therefore
 * per-character HOUSE RULES (HouseRules.mergeStartingDuplicates, HouseRules.sellBackStartingEquipment):
 *   - merge duplicates is ON by default (the owner asked for it as the app behaviour, which departs from
 *     the opt-in preference of the rules-compliance steering), and
 *   - selling starting gear back is OFF by default.
 * With a rule off the book behaviour applies: both copies are kept and nothing is sold.
 *
 * Every price is the catalog's PHB 2024 chapter 6 price (weapons, armor and Adventuring Gear tables);
 * 1 GP = 10 SP = 100 CP (PHB "Coins"). An item the PHB lists without a price is never valued.
 */

import type { InventoryItem } from '../types/character';
import type { BackgroundData } from '../data/backgrounds';
import { BACKGROUND_OPTION_B_GOLD } from '../data/backgrounds';
import { getArmor } from '../data/armor';
import { getEquipment } from '../data/equipment';
import { getWeapon } from '../data/weapons';
import type { Breakdown, BreakdownComponent } from './breakdown';
import { backgroundEquipmentPicks, backgroundPackageItems, backgroundToolName } from './backgrounds';
import {
  cartCopper,
  classEquipmentOptions,
  formatCopper,
  gpToCopper,
  resolveOptionItems,
  shopCatalog,
  trimCartToBudget,
} from './starting-equipment';
import type { Cart, ClassOptionId } from './starting-equipment';

// --- Rules -------------------------------------------------------------------

/** The two per-character house rules that shape the starting equipment. */
export interface StartingRules {
  /** Drop the background's copy of an item the class set also gives and refund its PHB price. ON by default. */
  mergeDuplicates: boolean;
  /** Let the player sell auto-configured starting gear back for its PHB price. OFF by default. */
  sellBack: boolean;
}

export const DEFAULT_STARTING_RULES: StartingRules = { mergeDuplicates: true, sellBack: false };

/** Reads the rules from stored values (a draft or a character's houseRules): merge is on unless false, sell back is off unless true. */
export function startingRulesFrom(
  stored: { mergeDuplicates?: boolean; sellBack?: boolean } | undefined,
): StartingRules {
  return { mergeDuplicates: stored?.mergeDuplicates !== false, sellBack: stored?.sellBack === true };
}

// --- Prices ------------------------------------------------------------------

/** Pieces in one purchasable bundle (ammunition), else 1. */
function bundleSize(kind: InventoryItem['kind'], catalogId: string): number {
  if (kind !== 'equipment') return 1;
  const size = getEquipment(catalogId)?.packageSize;
  return size && size > 0 ? size : 1;
}

/**
 * The PHB price in copper of `quantity` pieces of a catalog item, or undefined when the item has no
 * catalog entry or the book prints no price for it. Ammunition is priced per bundle (PHB Ammunition
 * table: 20 Arrows 1 GP), so a quantity counts pieces.
 */
export function catalogValueCopper(kind: InventoryItem['kind'], catalogId: string, quantity: number): number | undefined {
  if (kind === 'weapon') {
    const w = getWeapon(catalogId);
    return w ? gpToCopper(w.costGp) * quantity : undefined;
  }
  if (kind === 'armor') {
    const a = getArmor(catalogId);
    return a ? gpToCopper(a.costGp) * quantity : undefined;
  }
  const e = getEquipment(catalogId);
  if (!e || e.unpriced || typeof e.costGp !== 'number') return undefined;
  return Math.round((gpToCopper(e.costGp) * quantity) / bundleSize(kind, catalogId));
}

/** The display name of an inventory item (catalog name, else its own name). */
export function startingItemName(item: Pick<InventoryItem, 'kind' | 'catalogId' | 'name'>): string {
  if (item.catalogId) {
    const n =
      item.kind === 'weapon'
        ? getWeapon(item.catalogId)?.name
        : item.kind === 'armor'
          ? getArmor(item.catalogId)?.name
          : getEquipment(item.catalogId)?.name;
    if (n) return n;
  }
  return item.name ?? item.catalogId ?? 'Item';
}

/** What a price is made of, e.g. "Dagger x 2 at 2 GP each" or "Arrows x 20 (1 bundle of 20 at 1 GP)". */
function valueLabel(kind: InventoryItem['kind'], catalogId: string, name: string, quantity: number): string {
  const size = bundleSize(kind, catalogId);
  if (size > 1) {
    const bundleCost = catalogValueCopper(kind, catalogId, size) ?? 0;
    const bundles = quantity / size;
    return `${name} \u00d7 ${quantity} (${Number.isInteger(bundles) ? bundles : bundles.toFixed(2)} bundle${bundles === 1 ? '' : 's'} of ${size} at ${formatCopper(bundleCost)})`;
  }
  const unit = catalogValueCopper(kind, catalogId, 1) ?? 0;
  return `${name} \u00d7 ${quantity} at ${formatCopper(unit)} each`;
}

const gp = (copper: number): number => Math.round(copper) / 100;

/** The line key of an item: "<kind>:<catalogId>" for a catalog item, undefined for a custom one. */
function itemKey(item: InventoryItem): string | undefined {
  return item.catalogId ? `${item.kind}:${item.catalogId}` : undefined;
}

// --- Inputs ------------------------------------------------------------------

/** Everything the plan needs from the wizard. */
export interface StartingInput {
  classId: string;
  classOption: ClassOptionId | string;
  /** Picks for 'choose a type' entries; background picks carry the Background prefix. */
  classPicks: Record<string, string>;
  background: BackgroundData | undefined;
  backgroundChoice: 'A' | 'B';
  /** The tool picked on the Background step, for its '(same as above)' package entries. */
  toolProficiency?: string;
  rules: StartingRules;
  /** Pieces sold back per line key (see StartingLine.key). */
  sellBack: Record<string, number>;
  cart: Cart;
}

export interface StartingItems {
  classItems: InventoryItem[];
  backgroundItems: InventoryItem[];
  classGoldGp: number;
  backgroundGoldGp: number;
}

/** The class option's and background's items and gold, as the wizard would grant them. */
export function resolveStartingItems(input: Pick<StartingInput, 'classId' | 'classOption' | 'classPicks' | 'background' | 'backgroundChoice' | 'toolProficiency'>): StartingItems {
  const option = classEquipmentOptions(input.classId).find((o) => o.id === input.classOption);
  const classItems = option ? resolveOptionItems(option, input.classPicks).items : [];
  const bg = input.background;
  const toolName = bg ? backgroundToolName(bg, input.toolProficiency || bg.tool.id) : undefined;
  const backgroundItems =
    bg && input.backgroundChoice === 'A'
      ? backgroundPackageItems(bg, toolName, backgroundEquipmentPicks(input.classPicks))
      : [];
  return {
    classItems,
    backgroundItems,
    classGoldGp: option?.goldGp ?? 0,
    backgroundGoldGp: !bg ? 0 : input.backgroundChoice === 'A' ? bg.equipment.packageGold : BACKGROUND_OPTION_B_GOLD,
  };
}

// --- The plan ----------------------------------------------------------------

/** A background item dropped because the class set already gives it. */
export interface DroppedDuplicate {
  key: string;
  kind: InventoryItem['kind'];
  catalogId: string;
  name: string;
  quantity: number;
  refundCopper: number;
  breakdown: Breakdown;
}

/** A duplicate that is kept because the book prints no price to refund. */
export interface KeptDuplicate {
  name: string;
  quantity: number;
  note: string;
}

export type StartingSource = 'class' | 'background';

/** One sellable (or not) line of the auto-configured gear, after duplicates are merged. */
export interface StartingLine {
  /** "<source>|<kind>:<catalogId>" or "<source>|name:<name>". */
  key: string;
  source: StartingSource;
  kind: InventoryItem['kind'];
  catalogId?: string;
  name: string;
  /** Pieces the set gives after merging. */
  quantity: number;
  /** Pieces sold back so far (always 0 when the rule is off). */
  sold: number;
  /** Pieces one click sells: a whole bundle for ammunition, else 1. */
  step: number;
  /** Copper for all `quantity` pieces; undefined when the book prints no price. */
  valueCopper?: number;
  /** Copper credited for the pieces sold so far. */
  soldCopper: number;
  /** Copper credited if one more step is sold. */
  nextStepCopper?: number;
  /** Why the line cannot be sold. */
  unsellableReason?: string;
  breakdown?: Breakdown;
}

export interface Purchase {
  key: string;
  name: string;
  count: number;
  costCopper: number;
}

export interface StartingPurse {
  classGoldCopper: number;
  backgroundGoldCopper: number;
  refundCopper: number;
  soldCopper: number;
  /** Everything that can be spent: gold + refunds + sell-backs. */
  budgetCopper: number;
  spentCopper: number;
  remainingCopper: number;
}

export interface StartingPlan {
  rules: StartingRules;
  /** Class items that reach the inventory (after sell-backs). */
  classItems: InventoryItem[];
  /** Background items that reach the inventory (after merging and sell-backs). */
  backgroundItems: InventoryItem[];
  dropped: DroppedDuplicate[];
  keptDuplicates: KeptDuplicate[];
  lines: StartingLine[];
  purchases: Purchase[];
  purse: StartingPurse;
  /** True when the player sold something back (the inventory is customized). */
  customized: boolean;
}

/** Builds a plan from the two item sets. Pure; unknown sell-back keys are ignored and amounts clamped. */
export function planStartingEquipment(
  items: StartingItems,
  rules: StartingRules,
  sellBack: Record<string, number>,
  cart: Cart,
): StartingPlan {
  // 1. Merge duplicates: the class set is applied first, so the background's copy is the one dropped.
  const dropped: DroppedDuplicate[] = [];
  const keptDuplicates: KeptDuplicate[] = [];
  let backgroundItems = items.backgroundItems;
  if (rules.mergeDuplicates) {
    const classKeys = new Set(items.classItems.map(itemKey).filter((k): k is string => k !== undefined));
    const droppedByKey = new Map<string, DroppedDuplicate>();
    const keptByKey = new Map<string, KeptDuplicate>();
    backgroundItems = items.backgroundItems.filter((item) => {
      const key = itemKey(item);
      if (!key || !item.catalogId || !classKeys.has(key)) return true;
      const name = startingItemName(item);
      const value = catalogValueCopper(item.kind, item.catalogId, item.quantity);
      if (value === undefined) {
        const prev = keptByKey.get(key);
        if (prev) prev.quantity += item.quantity;
        else
          keptByKey.set(key, {
            name,
            quantity: item.quantity,
            note: `${name} appears in both sets, but the PHB prints no price for it, so the background copy is kept and nothing is refunded.`,
          });
        return true;
      }
      const prev = droppedByKey.get(key);
      const quantity = (prev?.quantity ?? 0) + item.quantity;
      const refundCopper = (prev?.refundCopper ?? 0) + value;
      droppedByKey.set(key, {
        key,
        kind: item.kind,
        catalogId: item.catalogId,
        name,
        quantity,
        refundCopper,
        breakdown: {
          total: gp(refundCopper),
          components: [{ label: valueLabel(item.kind, item.catalogId, name, quantity), value: gp(refundCopper) }],
        },
      });
      return false;
    });
    dropped.push(...droppedByKey.values());
    keptDuplicates.push(...keptByKey.values());
  }
  const refundCopper = dropped.reduce((sum, d) => sum + d.refundCopper, 0);

  // 2. Sell-back lines: the merged sets, grouped per source and item.
  const lines: StartingLine[] = [];
  const sources: [StartingSource, InventoryItem[]][] = [
    ['class', items.classItems],
    ['background', backgroundItems],
  ];
  for (const [source, list] of sources) {
    const byKey = new Map<string, StartingLine>();
    for (const item of list) {
      const name = startingItemName(item);
      const itemK = itemKey(item);
      const key = `${source}|${itemK ?? `name:${name}`}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.quantity += item.quantity;
        continue;
      }
      const line: StartingLine = {
        key,
        source,
        kind: item.kind,
        ...(item.catalogId ? { catalogId: item.catalogId } : {}),
        name,
        quantity: item.quantity,
        sold: 0,
        step: item.catalogId ? bundleSize(item.kind, item.catalogId) : 1,
        soldCopper: 0,
      };
      byKey.set(key, line);
      lines.push(line);
    }
  }
  for (const line of lines) {
    const value = line.catalogId ? catalogValueCopper(line.kind, line.catalogId, line.quantity) : undefined;
    if (value === undefined) {
      line.unsellableReason = `The PHB prints no price for ${line.name}, so it cannot be sold back.`;
      continue;
    }
    line.valueCopper = value;
    if (!rules.sellBack || !line.catalogId) continue;
    const wanted = Math.floor(sellBack[line.key] ?? 0);
    line.sold = Math.min(Math.max(0, wanted), line.quantity);
    line.soldCopper = line.sold > 0 ? (catalogValueCopper(line.kind, line.catalogId, line.sold) ?? 0) : 0;
    const nextSold = Math.min(line.quantity, line.sold + line.step);
    line.nextStepCopper =
      line.sold < line.quantity ? (catalogValueCopper(line.kind, line.catalogId, nextSold) ?? 0) - line.soldCopper : undefined;
    if (line.sold > 0) {
      line.breakdown = {
        total: gp(line.soldCopper),
        components: [{ label: valueLabel(line.kind, line.catalogId, line.name, line.sold), value: gp(line.soldCopper) }],
      };
    }
  }
  const soldCopper = lines.reduce((sum, l) => sum + l.soldCopper, 0);

  // 3. Take the sold pieces out of the item lists (the first matching items first).
  const remaining = new Map(lines.filter((l) => l.sold > 0).map((l) => [l.key, l.sold]));
  const reduce = (source: StartingSource, list: InventoryItem[]): InventoryItem[] =>
    list.flatMap((item) => {
      const key = `${source}|${itemKey(item) ?? `name:${startingItemName(item)}`}`;
      const left = remaining.get(key) ?? 0;
      if (left <= 0) return [item];
      const take = Math.min(left, item.quantity);
      remaining.set(key, left - take);
      return item.quantity - take > 0 ? [{ ...item, quantity: item.quantity - take }] : [];
    });
  const classItems = reduce('class', items.classItems);
  const finalBackground = reduce('background', backgroundItems);

  // 4. Purchases and the purse.
  const byShopKey = new Map(shopCatalog().map((e) => [e.key, e]));
  const purchases: Purchase[] = Object.entries(cart)
    .filter(([, count]) => count > 0)
    .flatMap(([key, count]) => {
      const entry = byShopKey.get(key);
      return entry ? [{ key, name: entry.name, count, costCopper: gpToCopper(entry.costGp) * count }] : [];
    });
  const classGoldCopper = gpToCopper(items.classGoldGp);
  const backgroundGoldCopper = gpToCopper(items.backgroundGoldGp);
  const budgetCopper = classGoldCopper + backgroundGoldCopper + refundCopper + soldCopper;
  const spentCopper = cartCopper(cart);

  return {
    rules,
    classItems,
    backgroundItems: finalBackground,
    dropped,
    keptDuplicates,
    lines,
    purchases,
    purse: {
      classGoldCopper,
      backgroundGoldCopper,
      refundCopper,
      soldCopper,
      budgetCopper,
      spentCopper,
      remainingCopper: budgetCopper - spentCopper,
    },
    customized: soldCopper > 0,
  };
}

/** The plan for the wizard's current choices. */
export function buildStartingPlan(input: StartingInput): StartingPlan {
  return planStartingEquipment(resolveStartingItems(input), input.rules, input.sellBack, input.cart);
}

/**
 * Brings the sell-backs and the cart back in line with the current choices: sell-backs for a line that
 * is gone (a changed option, background or pick), an unpriced item, or while the rule is off are
 * dropped and clamped, then purchases are trimmed (latest first) until the cart fits the purse.
 */
export function normalizeStartingState(input: StartingInput): { sellBack: Record<string, number>; cart: Cart } {
  const plan = buildStartingPlan(input);
  const sellBack = Object.fromEntries(plan.lines.filter((l) => l.sold > 0).map((l) => [l.key, l.sold]));
  const wholeCart: Cart = Object.fromEntries(Object.entries(input.cart).filter(([, n]) => Number.isInteger(n) && n > 0));
  // Selling more can never be needed to cover a cart, so trimming is against the budget this plan has.
  return { sellBack, cart: trimCartToBudget(wholeCart, plan.purse.budgetCopper) };
}

/** The new sell-back record after selling one more step of a line, or undefined if nothing more can be sold. */
export function sellMore(line: StartingLine, sellBack: Record<string, number>): Record<string, number> | undefined {
  if (line.valueCopper === undefined || line.sold >= line.quantity) return undefined;
  return { ...sellBack, [line.key]: Math.min(line.quantity, line.sold + line.step) };
}

/**
 * The new sell-back record after undoing one step, or undefined when there is nothing to undo or the
 * purse could not cover it (undoing re-adds the item and deducts its gold; the purse never goes negative).
 */
export function undoSell(
  plan: StartingPlan,
  line: StartingLine,
  sellBack: Record<string, number>,
): Record<string, number> | undefined {
  if (line.sold <= 0 || !line.catalogId) return undefined;
  const undo = line.sold % line.step || line.step;
  const nextSold = line.sold - undo;
  const deduct = line.soldCopper - (nextSold > 0 ? (catalogValueCopper(line.kind, line.catalogId, nextSold) ?? 0) : 0);
  if (plan.purse.remainingCopper - deduct < 0) return undefined;
  const next = { ...sellBack };
  if (nextSold > 0) next[line.key] = nextSold;
  else delete next[line.key];
  return next;
}

// --- Breakdowns --------------------------------------------------------------

/** "Duplicate refunds" as a breakdown in GP: one component per dropped item. */
export function refundsBreakdown(plan: StartingPlan): Breakdown {
  return {
    total: gp(plan.purse.refundCopper),
    components: plan.dropped.map<BreakdownComponent>((d) => ({
      label: valueLabel(d.kind, d.catalogId, d.name, d.quantity),
      value: gp(d.refundCopper),
    })),
  };
}

/** "Sold back" as a breakdown in GP: one component per sold line. */
export function soldBreakdown(plan: StartingPlan): Breakdown {
  const sold = plan.lines.filter((l) => l.sold > 0 && l.catalogId);
  return {
    total: gp(plan.purse.soldCopper),
    components: sold.map<BreakdownComponent>((l) => ({
      label: valueLabel(l.kind, l.catalogId as string, l.name, l.sold),
      value: gp(l.soldCopper),
    })),
  };
}

/**
 * The starting purse in GP: class gold + background gold + duplicate refunds + sell-backs - purchases.
 * The refund and sell-back parts appear only when their rule is in play, so with both rules quiet the
 * breakdown is the plain gold-minus-purchases one. Never below 0, like grantStartingEquipment.
 */
export function purseBreakdown(plan: StartingPlan): Breakdown {
  const p = plan.purse;
  const components: BreakdownComponent[] = [
    { label: 'Class starting gold (GP)', value: gp(p.classGoldCopper) },
    { label: 'Background gold (GP)', value: gp(p.backgroundGoldCopper) },
  ];
  if (plan.rules.mergeDuplicates && p.refundCopper > 0) {
    components.push({ label: 'Duplicate refunds (GP)', value: gp(p.refundCopper) });
  }
  if (plan.rules.sellBack) components.push({ label: 'Sold back (GP)', value: gp(p.soldCopper) });
  const spent = -gp(p.spentCopper);
  components.push({ label: 'Spent on purchases (GP)', value: spent === 0 ? 0 : spent });
  return { total: Math.max(0, gp(p.remainingCopper)), components };
}
