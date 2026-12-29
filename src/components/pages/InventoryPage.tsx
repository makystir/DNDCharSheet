import { useEffect, useRef, useState } from 'react';
import { Scale, Shield as ShieldIcon, Sword, Package, Pencil, X } from 'lucide-react';
import type { Character, InventoryItem } from '../../types/character';
import { characterArmorClassBreakdown } from '../../logic/armor-class';
import { isUsableItem, potionHealingOf, type PotionHealing } from '../../logic/usable-items';
import { PotionHealingPanel } from './PotionHealingPanel';
import { equippedHandCount, handCountWarning } from '../../logic/hand-count';
import { withItemQuantity } from '../../logic/ammunition';
import {
  carriedWeightBreakdown,
  carryingCapacityBreakdown,
  characterCoins,
  formatEncumbrance,
  getEncumbranceLevel,
} from '../../logic/encumbrance';
import { resolveWeapon } from '../../logic/weapons';
import { effectiveAbilityScores } from '../../logic/feats';
import {
  resolveWeaponTooltip,
  resolveWeaponPropertyChips,
  resolveArmorTooltip,
  resolveItemTooltip,
} from '../../logic/tooltip-content';
import { WEAPON_LIST, getWeapon, type WeaponData } from '../../data/weapons';
import { ARMOR_LIST, getArmor } from '../../data/armor';
import { EQUIPMENT_LIST, getEquipment, type EquipmentData } from '../../data/equipment';
import { newCharacterId } from '../../storage/character-store';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { EmptyState } from '../shared/EmptyState';
import { ProgressBar } from '../shared/ProgressBar';
import { ViewModeToggle } from '../shared/ViewModeToggle';
import { useViewMode } from '../../hooks/useViewMode';
import { useUndoToast } from '../../hooks/useUndoToast';
import { CraftingCard } from './CraftingCard';
import { PropertiesCard } from './PropertiesCard';
import { Toast } from '../shared/Toast';
import { Picker } from '../shared/Picker';
import { BuyGearDialog } from './BuyGearDialog';
import { isBuyable, purchaseGear, undoPurchase, COIN_LABELS, type PurchaseReceipt } from '../../logic/gear-purchase';
import type { CurrencyAmount } from '../../logic/currency';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { ConsumablesPanel } from '../shared/ConsumablesPanel';
import { AddItemMenu } from './AddItemMenu';
import { CarriedWeightValue } from './CarriedWeightValue';
import { HouseRuleIndicator } from '../combat/HouseRuleIndicator';
import { Stepper } from '../shared/Stepper';
import { LootCard } from './LootCard';
import { AttunementCard } from './AttunementCard';
import { MagicItemControls } from './MagicItemControls';
import { attuneBlockMessage, attuneBlockedReason, attunementLimitBreakdown, setItemAttuned } from '../../logic/attunement';
import styles from './InventoryPage.module.css';
export interface InventoryPageProps {
  character: Character;
  onChange: (next: Character) => void;
  /** Changes each time the shell asks to open the redeem-code box (UX report P10). */
  redeemRequest?: number | null;
  /** Called once the request was taken, so a later visit does not open the box again. */
  onRedeemHandled?: () => void;
}
/** Display name for an inventory item (instance override, else catalog, else fallback). */
function itemName(item: InventoryItem): string {
  if (item.name) return item.name;
  if (item.kind === 'weapon' && item.catalogId) return getWeapon(item.catalogId)?.name ?? 'Weapon';
  if (item.kind === 'armor' && item.catalogId) return getArmor(item.catalogId)?.name ?? 'Armor';
  if (item.kind === 'equipment' && item.catalogId)
    return getEquipment(item.catalogId)?.name ?? 'Item';
  return 'Custom item';
}

/** Static damage string for a resolved weapon (no attack rolling — A5). */
function weaponDamage(w: WeaponData): string {
  return w.properties.includes('versatile') && w.versatileDice
    ? `${w.damageDice} ${w.damageType} (${w.versatileDice})`
    : `${w.damageDice} ${w.damageType}`;
}

/**
 * The Inventory tab (Stage A3).
 *
 * DELIBERATE ui-parity deviation (blueprint decision 7.6): PWACharSheet renders
 * Gear as a SUB-tab of Character. The D&D app surfaces Inventory as a TOP-LEVEL
 * tab, because navigation was built to anticipate it (navItems comment) and AC
 * lives on the Combat tab, so an Inventory top tab sits naturally beside it.
 * Inside the tab, GearTab's section ORDER and card/grid PRESENTATION are
 * mirrored (encumbrance bar → weapons → armor → other gear → consumables →
 * coins + encumbrance breakdown). The WFRP TransferControl/Treasury column and
 * the WFRP ArmourMap/hit-location section are dropped (no D&D analogue).
 *
 * Phased (blueprint decision 7.7): drag-reorder and the mobile long-press
 * ContextualMenu are NOT built this stage; the cards/list ViewModeToggle,
 * AddButton, ConsumablesPanel, and Picker ARE shipped. Weapon cards show STATIC
 * stats only (attack/damage rolling is A5).
 */
export function InventoryPage({ character, onChange, redeemRequest, onRedeemHandled }: InventoryPageProps) {
  const { mode: gearView, setMode: setGearView } = useViewMode('viewmode-inventory-gear', 'cards');
  const undoToast = useUndoToast();
  const [showWeaponPicker, setShowWeaponPicker] = useState(false);
  const [showArmorPicker, setShowArmorPicker] = useState(false);
  const [showGearPicker, setShowGearPicker] = useState(false);
  // The catalog gear being bought with coins (O15), or null.
  const [buying, setBuying] = useState<EquipmentData | null>(null);
  // What the open picker last added, so it can stay open and confirm each pick (name and how many this visit).
  const [pickerAdded, setPickerAdded] = useState<{ id: string; name: string; count: number } | null>(null);
  // The id of the custom (catalog-less) item currently open for editing, so its
  // name/weight/notes can be set (finding #2). Null = no item open.
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  // Why the last attunement attempt was refused (UX report P22), or null.
  const [attuneMessage, setAttuneMessage] = useState<string | null>(null);
  // The Potion of Healing just used, waiting for its healing roll (improvement program A5).
  const [potionUse, setPotionUse] = useState<{ key: number; potion: PotionHealing } | null>(null);

  const inventory = character.inventory ?? [];
  const equipped = character.equipped ?? {};
  const weapons = inventory.filter((i) => i.kind === 'weapon');
  const armors = inventory.filter((i) => i.kind === 'armor');
  // Other gear excludes dose-tracked consumables (those live in ConsumablesPanel).
  const gear = inventory.filter((i) => i.kind === 'equipment' && i.maxDoses === undefined);

  const coins = characterCoins(character);
  // PHB 2024 Two-Handed property and Shield: advisory only, the page stays permissive.
  const handWarning = handCountWarning(equippedHandCount(character, itemName));
  // The same Armor Class assembly the Combat page and Overview show (one number everywhere).
  const acBd = characterArmorClassBreakdown(character);

  // ── Derived totals (calculated-totals) ──
  const capacityBd = carryingCapacityBreakdown(character);
  const carriedBd = carriedWeightBreakdown(character);
  const encLevel = getEncumbranceLevel(
    carriedBd.total,
    capacityBd.total,
    effectiveAbilityScores(character).str,
    character.houseRules?.variantEncumbrance,
  );

  // ── Inventory mutation helpers ──
  const setInventory = (next: InventoryItem[]) => onChange({ ...character, inventory: next });

  const addItem = (item: InventoryItem) => setInventory([...inventory, item]);

  // The undo toast outlives this render: restore against the LATEST character so edits made while it shows are kept.
  const latest = useRef({ character, onChange });
  useEffect(() => {
    latest.current = { character, onChange };
  });

  const removeItem = (id: string, message?: string) => {
    const index = inventory.findIndex((i) => i.id === id);
    if (index === -1) return;
    const removed = inventory[index];
    const wasArmor = equipped.armorItemId === id;
    const wasShield = equipped.shieldItemId === id;
    const wasWeapon = equipped.weaponItemIds?.includes(id) ?? false;
    const nextEquipped = { ...equipped };
    if (wasArmor) delete nextEquipped.armorItemId;
    if (wasShield) delete nextEquipped.shieldItemId;
    if (wasWeapon) {
      nextEquipped.weaponItemIds = (equipped.weaponItemIds ?? []).filter((w) => w !== id);
    }
    onChange({
      ...character,
      inventory: inventory.filter((i) => i.id !== id),
      equipped: nextEquipped,
    });
    undoToast.show(message ?? `${itemName(removed)} removed`, removed, index, (item, at) => {
      const { character: current, onChange: emit } = latest.current;
      const list = current.inventory ?? [];
      if (list.some((i) => i.id === id)) return;
      const eq = { ...(current.equipped ?? {}) };
      // Put the item back in the slot it held, unless something else has taken that slot since.
      if (wasArmor && eq.armorItemId === undefined) eq.armorItemId = id;
      if (wasShield && eq.shieldItemId === undefined) eq.shieldItemId = id;
      if (wasWeapon) eq.weaponItemIds = [...(eq.weaponItemIds ?? []), id];
      const next = [...list];
      next.splice(Math.min(at, next.length), 0, item as InventoryItem);
      emit({ ...current, inventory: next, equipped: eq });
    });
  };
  const setQuantity = (id: string, qty: number) => setInventory(withItemQuantity(inventory, id, qty, 1));

  // ── Equip toggles ──
  const toggleWeaponEquipped = (id: string) => {
    const current = equipped.weaponItemIds ?? [];
    const next = current.includes(id) ? current.filter((w) => w !== id) : [...current, id];
    onChange({ ...character, equipped: { ...equipped, weaponItemIds: next } });
  };

  // PHB 2024 "Armor: One at a Time" — a single worn suit. Equipping one armor
  // replaces any other; toggling the equipped one unequips it.
  const toggleArmorEquipped = (id: string) =>
    onChange({
      ...character,
      equipped: { ...equipped, armorItemId: equipped.armorItemId === id ? undefined : id },
    });

  // PHB 2024 "Armor: One at a Time" — a single wielded Shield.
  const toggleShieldEquipped = (id: string) =>
    onChange({
      ...character,
      equipped: { ...equipped, shieldItemId: equipped.shieldItemId === id ? undefined : id },
    });

  // -- Attunement (UX report P22): count and remind; the book's two refusals (limit, same item twice) are explained, never silent.
  const toggleAttuned = (item: InventoryItem, on: boolean) => {
    const next = setItemAttuned(character, item.id, on, itemName);
    if (next) {
      setAttuneMessage(null);
      onChange(next);
      return;
    }
    const block = attuneBlockedReason(character, item, itemName);
    if (block) setAttuneMessage(attuneBlockMessage(block, attunementLimitBreakdown(character).total, itemName(item)));
  };
  // -- Use an item (UX report P17): takes one from the stack; the item's effect is read in its text and applied by hand.
  // The last one leaves the list with the same Undo toast as Remove; a larger stack goes down by one (the shell's Undo toast covers it).
  const consumeItem = (item: InventoryItem) => {
    const potion = potionHealingOf(item);
    if (potion) setPotionUse((prev) => ({ key: (prev?.key ?? 0) + 1, potion }));
    if (item.quantity > 1) {
      setInventory(withItemQuantity(inventory, item.id, item.quantity - 1, 1));
    } else {
      removeItem(item.id, `${itemName(item)} used`);
    }
  };
  // ── Catalog add handlers ──
  // The pickers stay open after a pick and show "Added: X" (with "x2" on repeats).
  const noteAdded = (id: string, name: string) =>
    setPickerAdded((prev) => ({ id, name, count: prev?.id === id ? prev.count + 1 : 1 }));
  const closePicker = () => {
    setShowWeaponPicker(false);
    setShowArmorPicker(false);
    setShowGearPicker(false);
    setPickerAdded(null);
  };
  const pickerStatus = pickerAdded
    ? `Added: ${pickerAdded.name}${pickerAdded.count > 1 ? ` x${pickerAdded.count}` : ''}`
    : undefined;

  // Weapons and armor stay separate rows (each is equipped on its own).
  const addWeaponFromCatalog = (w: WeaponData) => {
    addItem({ id: newCharacterId(), kind: 'weapon', catalogId: w.id, quantity: 1 });
    noteAdded(w.id, w.name);
  };
  const addArmorFromCatalog = (a: (typeof ARMOR_LIST)[number]) => {
    addItem({ id: newCharacterId(), kind: 'armor', catalogId: a.id, quantity: 1 });
    noteAdded(a.id, a.name);
  };
  // Re-adding gear already carried (same catalog entry) raises its quantity instead of adding a duplicate row.
  const addGearFromCatalog = (e: EquipmentData) => {
    const existing = inventory.find((i) => i.kind === 'equipment' && i.catalogId === e.id && i.maxDoses === undefined);
    if (existing) setQuantity(existing.id, existing.quantity + 1);
    else addItem({ id: newCharacterId(), kind: 'equipment', catalogId: e.id, quantity: 1 });
    noteAdded(e.id, e.name);
  };

  // Buy (O15): pay the coins the player chose and add the item in one change; Undo returns both.
  // Returns a message when it cannot be done (the dialog stays open and shows it), or null on success.
  const buyGear = (e: EquipmentData, payment: CurrencyAmount): string | null => {
    const result = purchaseGear(character, e, payment, newCharacterId());
    if (!result.ok) {
      if (result.reason === 'insufficient') {
        const short = COIN_LABELS.find((c) => c.key === result.short);
        const have = short ? coins[short.key] : 0;
        return `You only have ${have} ${short?.short ?? 'of that coin'}.`;
      }
      return 'Enter the coins you pay with.';
    }
    onChange(result.character);
    setBuying(null);
    undoToast.show(`Bought ${e.name}`, result.receipt, 0, (receipt) => {
      const { character: current, onChange: emit } = latest.current;
      emit(undoPurchase(current, receipt as PurchaseReceipt));
    });
    return null;
  };

  // ── Custom item field editing (finding #2) ──
  // Update one supported field on a custom item instance.
  const setItemField = <K extends keyof InventoryItem>(
    id: string,
    key: K,
    value: InventoryItem[K],
  ) => setInventory(inventory.map((i) => (i.id === id ? { ...i, [key]: value } : i)));

  // Add a blank custom item (name empty so the edit form is required), then open
  // it for editing immediately — mirroring GearTab's "Add Custom" → inline edit.
  const addCustom = (kind: InventoryItem['kind']) => {
    const id = newCharacterId();
    addItem({ id, kind, name: '', quantity: 1 });
    setEditingItemId(id);
  };

  /** A custom item is one with no catalog entry (editable name/weight/notes). */
  const isCustom = (item: InventoryItem) => item.catalogId === undefined;

  /**
   * Inline edit form for a custom item (finding #2): name, weight (lb), and
   * notes. Ported from GearTab's inline custom-trapping editor. Persists onto
   * the supported InventoryItem fields (name/weightLb/notes) so encumbrance can
   * read the weight. The weight unit label differs for custom armour vs other
   * kinds only in copy.
   */
  const renderCustomEditForm = (item: InventoryItem) => (
    <div className={styles.customEditForm}>
      <input
        type="text"
        className={styles.customEditInput}
        placeholder="Name"
        value={item.name ?? ''}
        onChange={(e) => setItemField(item.id, 'name', e.target.value)}
        aria-label="Custom item name"
      />
      <div className={styles.customEditRow}>
        <label className={styles.customEditLabel}>
          Weight (lb)
          <input
            type="number"
            className={styles.customEditNumber}
            min={0}
            step="0.1"
            value={item.weightLb ?? ''}
            placeholder="0"
            onChange={(e) =>
              setItemField(
                item.id,
                'weightLb',
                e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0),
              )
            }
            aria-label="Custom item weight in pounds"
          />
        </label>
      </div>
      <input
        type="text"
        className={styles.customEditInput}
        placeholder="Notes"
        value={item.notes ?? ''}
        onChange={(e) =>
          setItemField(item.id, 'notes', e.target.value === '' ? undefined : e.target.value)
        }
        aria-label="Custom item notes"
      />
      <button
        type="button"
        className={styles.customEditDoneBtn}
        onClick={() => setEditingItemId(null)}
      >
        Done
      </button>
    </div>
  );

  return (
    <div className={styles.page}>
      {/* ── Encumbrance summary ──
          GearTab renders the top-of-tab ProgressBar bare (not inside a Card),
          so to keep card-parity this block is NOT wrapped in a Card (finding
          #5). The SectionHeader + Carried/Capacity totals line are a deliberate
          D&D addition the review accepted; only the Card nesting was the defect. */}
      <div className={styles.encSummary}>
        <SectionHeader icon={Scale} title="Encumbrance" />
        <ProgressBar
          current={carriedBd.total}
          max={capacityBd.total}
          level={encLevel}
          label={formatEncumbrance(carriedBd.total, capacityBd.total)}
          ariaLabel="Encumbrance progress"
        />
        <div className={styles.encTotalLine}>
          <span className={styles.fieldLabel}>Carried</span>
          <CarriedWeightValue breakdown={carriedBd} coins={coins}>
            {carriedBd.total} lb
          </CarriedWeightValue>
          <span className={styles.fieldLabel}>Capacity</span>
          <CalculatedValue label="Carrying capacity" breakdown={capacityBd}>
            {capacityBd.total} lb
          </CalculatedValue>
        </div>
      </div>

      <HouseRuleIndicator houseRules={character.houseRules} only={['variantEncumbrance', 'mergeStartingDuplicates', 'sellBackStartingEquipment']} />
      {/* One Add item button for weapons, armor and gear, catalog or custom. */}
      <AddItemMenu
        onAddWeapon={() => setShowWeaponPicker(true)}
        onAddArmor={() => setShowArmorPicker(true)}
        onAddGear={() => setShowGearPicker(true)}
        onAddCustom={addCustom}
      />
      {/* ── Weapons (two-line cards, static stats) ── */}
      <Card>
        <SectionHeader
          icon={Sword}
          title="Weapons"
        />
        {handWarning !== '' && (
          <p className={styles.handWarning} role="note" data-testid="hand-count-warning">
            {handWarning}
          </p>
        )}
        {weapons.length === 0 ? (
          <EmptyState
            icon={Sword}
            heading="No weapons yet"
            description="Add a weapon from the catalog, or create your own."
            compact
          />
        ) : (
          <div className={styles.weaponList}>
            {weapons.map((item) => {
              const resolved = resolveWeapon(item);
              const tip = resolveWeaponTooltip(item);
              const isEquipped = equipped.weaponItemIds?.includes(item.id) ?? false;
              if (isCustom(item) && editingItemId === item.id) {
                return (
                  <div key={item.id} className={styles.weaponCard}>
                    {renderCustomEditForm(item)}
                  </div>
                );
              }
              return (
                <div key={item.id} className={styles.weaponCard}>
                  <div className={styles.weaponNameRow}>
                    {tip ? (
                      <ContentTooltip content={tip} className={styles.weaponName}>
                        {itemName(item)}
                      </ContentTooltip>
                    ) : (
                      <span className={styles.weaponName}>{itemName(item)}</span>
                    )}
                  </div>
                  <div className={styles.weaponStatsRow}>
                    <span className={styles.statChip}>
                      {resolved ? weaponDamage(resolved) : 'Custom'}
                    </span>
                    {resolved &&
                      resolveWeaponPropertyChips(resolved).map((chip) =>
                        chip.tooltip ? (
                          <ContentTooltip
                            key={chip.label}
                            content={chip.tooltip}
                            className={styles.propChip}
                          >
                            {chip.label}
                          </ContentTooltip>
                        ) : (
                          <span key={chip.label} className={styles.propChip}>
                            {chip.label}
                          </span>
                        ),
                      )}
                    <label className={styles.equipToggle}>
                      <input
                        type="checkbox"
                        checked={isEquipped}
                        onChange={() => toggleWeaponEquipped(item.id)}
                        aria-label={`Equip ${itemName(item)}`}
                      />
                      <span>Equipped</span>
                    </label>
                    {isCustom(item) && (
                      <button
                        type="button"
                        className={styles.editBtn}
                        onClick={() => setEditingItemId(item.id)}
                        aria-label={`Edit ${itemName(item)}`}
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.deleteBtn}
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${itemName(item)}`}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <MagicItemControls character={character} item={item} name={itemName(item)} onChange={onChange} />
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* ── Armor and shields (single-select suit + single shield) ── */}
      <Card anchor="armor">
        <SectionHeader
          icon={ShieldIcon}
          title="Armor and shields"
          action={
            <div className={styles.actionRow}>
              <span className={styles.acLine}>
                <span className={styles.fieldLabel}>Armor Class</span>
                <CalculatedValue label="Armor Class" breakdown={acBd}>
                  {acBd.total}
                </CalculatedValue>
              </span>
            </div>
          }
        />
        {armors.length === 0 ? (
          <EmptyState
            icon={ShieldIcon}
            heading="No armor yet"
            description="Add armor or a shield from the catalog. Equipping it sets your Armor Class."
            compact
          />
        ) : (
          <div className={styles.armorList}>
            {armors.map((item) => {
              const data = item.catalogId ? getArmor(item.catalogId) : undefined;
              const tip = resolveArmorTooltip(item);
              const isShield = data?.category === 'shield';
              const isEquipped = isShield
                ? equipped.shieldItemId === item.id
                : equipped.armorItemId === item.id;
              const toggle = isShield
                ? () => toggleShieldEquipped(item.id)
                : () => toggleArmorEquipped(item.id);
              if (isCustom(item) && editingItemId === item.id) {
                return (
                  <div key={item.id} className={styles.armorRow}>
                    {renderCustomEditForm(item)}
                  </div>
                );
              }
              return (
                <div key={item.id} className={styles.armorRow}>
                  {tip ? (
                    <ContentTooltip content={tip} className={styles.armorName}>
                      {itemName(item)}
                    </ContentTooltip>
                  ) : (
                    <span className={styles.armorName}>{itemName(item)}</span>
                  )}
                  <span className={styles.armorMeta}>
                    {data
                      ? isShield
                        ? `+${data.baseAc} AC`
                        : `AC ${data.baseAc}${data.addsDex ? (data.dexCap !== undefined ? ` + Dex (max +${data.dexCap})` : ' + Dex') : ''}`
                      : 'Custom'}
                  </span>
                  <label className={styles.equipToggle}>
                    <input
                      type="checkbox"
                      checked={isEquipped}
                      onChange={toggle}
                      aria-label={`Equip ${itemName(item)}`}
                    />
                    <span>Equipped</span>
                  </label>
                  {isCustom(item) && (
                    <button
                      type="button"
                      className={styles.editBtn}
                      onClick={() => setEditingItemId(item.id)}
                      aria-label={`Edit ${itemName(item)}`}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${itemName(item)}`}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                  <MagicItemControls character={character} item={item} name={itemName(item)} onChange={onChange} />
                  {isCustom(item) && isEquipped && (
                    <p className={styles.armorNote} data-testid="custom-armor-note">
                      Custom armor has no catalog stats, so it does not set your AC. To use its AC, enter an Armor Class override on
                      Overview, Vitals, Adjust.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* ── Other gear (cards/list toggle, qty, add) ── */}
      <Card>
        <SectionHeader
          icon={Package}
          title="Other gear"
          action={
            <div className={styles.actionRow}>
              {gear.length > 0 && (
                <ViewModeToggle mode={gearView} onChange={setGearView} label="Gear view" />
              )}
            </div>
          }
        />
        {potionUse && (
          <PotionHealingPanel
            key={potionUse.key}
            character={character}
            potion={potionUse.potion}
            onChange={onChange}
            onDismiss={() => setPotionUse(null)}
          />
        )}
        {gear.length === 0 ? (
          <EmptyState icon={Package} heading="No gear yet" description="Add gear to start your list." compact />
        ) : (
          <div className={gearView === 'list' ? styles.gearList : styles.gearGrid}>
            {gear.map((item) => {
              const tip = resolveItemTooltip(item);
              if (isCustom(item) && editingItemId === item.id) {
                return (
                  <div
                    key={item.id}
                    className={gearView === 'list' ? styles.gearRow : styles.gearCard}
                  >
                    {renderCustomEditForm(item)}
                  </div>
                );
              }
              return (
                <div
                  key={item.id}
                  className={gearView === 'list' ? styles.gearRow : styles.gearCard}
                >
                  {tip ? (
                    <ContentTooltip content={tip} className={styles.gearName}>
                      {itemName(item)}
                    </ContentTooltip>
                  ) : (
                    <span className={styles.gearName}>{itemName(item)}</span>
                  )}
                  <div className={styles.gearControls}>
                    {isUsableItem(item) && (
                      <button
                        type="button"
                        className={styles.useBtn}
                        onClick={() => consumeItem(item)}
                        aria-label={`Use ${itemName(item)}`}
                      >
                        Use
                      </button>
                    )}
                    <Stepper
                      value={item.quantity}
                      min={1}
                      onChange={(n) => setQuantity(item.id, n)}
                      label={`Quantity of ${itemName(item)}`}
                      decreaseLabel={`Decrease quantity of ${itemName(item)}`}
                      increaseLabel={`Increase quantity of ${itemName(item)}`}
                    />
                    {isCustom(item) && (
                      <button
                        type="button"
                        className={styles.editBtn}
                        onClick={() => setEditingItemId(item.id)}
                        aria-label={`Edit ${itemName(item)}`}
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.deleteBtn}
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${itemName(item)}`}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <MagicItemControls character={character} item={item} name={itemName(item)} onChange={onChange} />
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* ── Consumables ──
          ConsumablesPanel owns its own Card (ported verbatim from GearTab's
          direct <ConsumablesPanel/> usage), so it is rendered directly here —
          NOT nested inside a second Card (finding #5: no card-in-card). */}
      <ConsumablesPanel character={character} onChange={onChange} />

      {/* Loot and Attunement sit together, compact, below the gear (UX report P16, P10): coins, recent changes and the one Redeem entry. */}
      <div className={styles.lootRow}>
        <LootCard
          character={character}
          onChange={onChange}
          onSearchGear={() => setShowGearPicker(true)}
          redeemRequest={redeemRequest}
          onRedeemHandled={onRedeemHandled}
        />
        <AttunementCard character={character} nameOf={itemName} onToggle={toggleAttuned} message={attuneMessage} />
      </div>

      {/* Properties (O29): the character's own Bastion; renders nothing unless the optional Bastions rule is on. */}
      <PropertiesCard character={character} onChange={onChange} />
      {/* Crafting (B2): renders nothing unless the Crafting setting is on. */}
      <CraftingCard character={character} />

      {/* ── Pickers ── */}
      {showWeaponPicker && (
        <Picker
          title="Add weapon"
          items={WEAPON_LIST}
          getLabel={(w) => w.name}
          getGroup={(w) => `${w.category === 'simple' ? 'Simple' : 'Martial'} ${w.range === 'melee' ? 'Melee' : 'Ranged'}`}
          onSelect={(w) => {
            addWeaponFromCatalog(w);
          }}
          status={pickerStatus}
          onClose={closePicker}
        />
      )}
      {showArmorPicker && (
        <Picker
          title="Add armor"
          items={ARMOR_LIST}
          getLabel={(a) => a.name}
          getGroup={(a) => a.category.charAt(0).toUpperCase() + a.category.slice(1)}
          onSelect={(a) => {
            addArmorFromCatalog(a);
          }}
          status={pickerStatus}
          onClose={closePicker}
        />
      )}
      {showGearPicker && (
        <Picker
          title="Add gear"
          items={EQUIPMENT_LIST}
          getLabel={(e) => e.name}
          getGroup={(e) => e.kind.charAt(0).toUpperCase() + e.kind.slice(1)}
          onSelect={(e) => {
            addGearFromCatalog(e);
          }}
          rowAction={{
            label: 'Buy',
            isVisible: isBuyable,
            ariaLabel: (e) => `Buy ${e.name}`,
            onAction: (e) => {
              closePicker();
              setBuying(e);
            },
          }}
          status={pickerStatus}
          onClose={closePicker}
        />
      )}
      {buying && <BuyGearDialog item={buying} coins={coins} onPay={(payment) => buyGear(buying, payment)} onCancel={() => setBuying(null)} />}
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </div>
  );
}
