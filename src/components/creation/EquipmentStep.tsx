import { useMemo, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { Ability, Character } from '../../types/character';
import { getClass } from '../../data/classes';
import { TRINKETS, rollTrinket } from '../../data/trinkets';
import { createDefaultRng } from '../../logic/random';
import { BACKGROUND_OPTION_B_GOLD } from '../../data/backgrounds';
import type { BackgroundData } from '../../data/backgrounds';
import { BACKGROUND_PICK_PREFIX, backgroundPickEntries, isSameAsAbove } from '../../logic/backgrounds';
import { CarriedWeight } from './CarriedWeight';
import type { Breakdown } from '../../logic/breakdown';
import type { TooltipContent } from '../../logic/tooltip-content';
import { resolveArmorTooltip, resolveItemTooltip, resolveWeaponTooltip } from '../../logic/tooltip-content';
import { MaybeContentTooltip } from '../shared/ContentTooltip';
import {
  cartCopper,
  classEquipmentOptions,
  entryItem,
  entryChoiceOptions,
  formatCopper,
  gpToCopper,
  purchaseWarnings,
  shopCatalog,
} from '../../logic/starting-equipment';
import type { Cart, ClassOptionId, GrantedTraining, ShopEntry, ShopSection } from '../../logic/starting-equipment';
import {
  DEFAULT_STARTING_RULES,
  buildStartingPlan,
  refundsBreakdown,
  sellMore,
  soldBreakdown,
  undoSell,
} from '../../logic/starting-equipment-plan';
import type { StartingPlan, StartingRules } from '../../logic/starting-equipment-plan';
import { HouseRuleIndicator } from '../combat/HouseRuleIndicator';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { SegmentedControl } from '../shared/SegmentedControl';
import styles from './CreationWizard.module.css';

export type BackgroundEquipmentChoice = 'A' | 'B';

export interface EquipmentStepProps {
  classId: string;
  background: BackgroundData | undefined;
  classOption: ClassOptionId;
  onClassOption: (id: ClassOptionId) => void;
  /** Player picks for "choose a type" entries, keyed by the entry as printed. */
  classPicks: Record<string, string>;
  onClassPick: (entry: string, name: string) => void;
  /** The tool picked for the background's tool proficiency, used for its '(same as above)' package entries. */
  backgroundTool?: string;
  /** The character as it would be built now, for the carried weight line. */
  carriedCharacter?: Character;
  backgroundChoice: BackgroundEquipmentChoice;
  onBackgroundChoice: (choice: BackgroundEquipmentChoice) => void;
  cart: Cart;
  /** Add (+1) or remove (-1) one purchase of a shop entry. */
  onCartChange: (key: string, delta: number) => void;
  /** The trinket's d100 result (1-100), or null for none. */
  trinketRoll: number | null;
  onTrinketRoll: (roll: number | null) => void;
  /** Current ability scores, used for the Strength / Heavy warnings. */
  scores: Partial<Record<Ability, number>>;
  /** Training a Divine / Primal Order adds (Protector, Warden), so it is not warned about. */
  granted?: GrantedTraining;
  /** Names of Weapon Mastery weapons the starting gear does not include (a hint, never a block). */
  masteryGaps?: string[];
  /** The starting equipment plan (merged duplicates, sell-backs, purse). Built from the other props when absent. */
  plan?: StartingPlan;
  /** The starting equipment house rules. Default: merge duplicates on, sell back off. */
  startRules?: StartingRules;
  /** Called when a house rule is switched. The rule toggles are hidden when absent. */
  onStartRules?: (rules: StartingRules) => void;
  /** Pieces sold back per starting-equipment line. */
  sellBack?: Record<string, number>;
  onSellBack?: (next: Record<string, number>) => void;
}

const SECTION_LABEL: Record<ShopSection, string> = {
  weapon: 'Weapons',
  armor: 'Armor',
  gear: 'Gear',
};

function gpText(copper: number): string {
  return formatCopper(copper);
}

/** An equipment entry as printed, with what the item is (a pack lists its contents) on hover or tap. */
function EntryText({ entry }: { entry: string }) {
  const item = entryItem(entry);
  const tip = item ? (resolveWeaponTooltip(item) ?? resolveArmorTooltip(item) ?? resolveItemTooltip(item)) : null;
  return (
    <MaybeContentTooltip content={tip} ariaLabel={`About ${entry}`}>
      {entry}
    </MaybeContentTooltip>
  );
}

function warningContent(name: string, warnings: string[]): TooltipContent {
  return {
    title: `${name}: heads up`,
    sections: warnings.map((text) => ({ label: 'Heads up', text })),
  };
}

/**
 * Wizard "Equipment" step. PHB 2024 "Choose Starting Equipment": the class and
 * the background each give starting equipment, and any coins gained here can be
 * spent right away on gear from chapter 6. Pick a package or take the gold, then
 * buy gear from the book's price lists. Purchases the class probably cannot use
 * well are flagged, never blocked.
 */
export function EquipmentStep({
  classId,
  background,
  classOption,
  onClassOption,
  classPicks,
  onClassPick,
  backgroundTool,
  carriedCharacter,
  backgroundChoice,
  onBackgroundChoice,
  cart,
  onCartChange,
  trinketRoll,
  onTrinketRoll,
  scores,
  granted,
  masteryGaps = [],
  plan: planProp,
  startRules = DEFAULT_STARTING_RULES,
  onStartRules,
  sellBack = {},
  onSellBack,
}: EquipmentStepProps) {
  const cls = getClass(classId);
  const options = useMemo(() => classEquipmentOptions(classId), [classId]);
  const option = options.find((o) => o.id === classOption) ?? options[0];
  const [section, setSection] = useState<ShopSection>('weapon');
  const [query, setQuery] = useState('');

  if (!cls || !option) return <p className={styles.hint}>Choose a class first.</p>;
  if (!background) return <p className={styles.hint}>Select a background first.</p>;

  const plan =
    planProp ??
    buildStartingPlan({
      classId,
      classOption,
      classPicks,
      background,
      backgroundChoice,
      toolProficiency: backgroundTool,
      rules: startRules,
      sellBack,
      cart,
    });
  const backgroundGold =
    backgroundChoice === 'A' ? background.equipment.packageGold : BACKGROUND_OPTION_B_GOLD;
  const budgetCopper = plan.purse.budgetCopper;
  const spentCopper = cartCopper(cart);
  const remainingCopper = budgetCopper - spentCopper;

  // PHB 2024 "Choose Starting Equipment" gold, plus duplicate refunds and sell-backs when those house rules apply.
  const breakdown: Breakdown = {
    total: remainingCopper / 100,
    components: [
      { label: `${cls.name} equipment gold`, value: option.goldGp },
      { label: `${background.name} equipment gold`, value: backgroundGold },
      ...(plan.purse.refundCopper > 0 ? [{ label: 'Duplicate refunds', value: plan.purse.refundCopper / 100 }] : []),
      ...(startRules.sellBack ? [{ label: 'Sold back', value: plan.purse.soldCopper / 100 }] : []),
      { label: 'Spent on purchases', value: -spentCopper / 100 },
    ],
  };
  const changeSellBack = (next: Record<string, number> | undefined) => {
    if (next) onSellBack?.(next);
  };

  const pickEntries = backgroundPickEntries(background);
  const catalog = shopCatalog();
  const byKey = new Map(catalog.map((e) => [e.key, e]));
  const needle = query.trim().toLowerCase();
  const visible = catalog.filter(
    (e) => e.section === section && (needle === '' || e.name.toLowerCase().includes(needle)),
  );

  const warningsFor = (entry: ShopEntry) => purchaseWarnings(classId, entry, scores, granted);
  const cartLines = Object.entries(cart)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => ({ entry: byKey.get(key), count }))
    .filter((l): l is { entry: ShopEntry; count: number } => l.entry !== undefined);
  const flagged = cartLines
    .map((l) => ({ ...l, warnings: warningsFor(l.entry) }))
    .filter((l) => l.warnings.length > 0);

  return (
    <>
      <section className={styles.equipBlock} aria-label="Class equipment">
        <h3 className={styles.guidanceTitle}>{cls.name} equipment</h3>
        <SegmentedControl
          ariaLabel="Class equipment choice"
          options={options.map((o) => ({
            value: o.id,
            label: o.entries.length === 0 ? `${o.goldGp} GP` : `Package ${o.id}`,
          }))}
          value={option.id}
          onChange={onClassOption}
        />
        {option.entries.length === 0 ? (
          <p className={styles.hint}>
            Take {option.goldGp} GP instead of a package, and buy your own gear below.
          </p>
        ) : (
          <ul className={styles.pkgList}>
            {option.entries.map((entry) => {
              const choices = entryChoiceOptions(entry);
              return (
                <li key={entry}>
                  {choices ? (
                    <label>
                      {entry}:{' '}
                      <select
                        className={styles.selectSmall}
                        aria-label={`Choose ${entry}`}
                        value={classPicks[entry] ?? ''}
                        onChange={(e) => onClassPick(entry, e.target.value)}
                      >
                        <option value="">Choose one…</option>
                        {choices.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <EntryText entry={entry} />
                  )}
                </li>
              );
            })}
            <li>{option.goldGp} GP</li>
          </ul>
        )}
        {masteryGaps.length > 0 && (
          <p className={styles.hint} role="note" data-testid="equip-mastery-hint">
            Weapon Mastery: you chose {masteryGaps.join(', ')}, which your starting gear does not include. You can only use a mastery when you attack
            with that weapon, so take a package that has it or buy it below. You can still continue.
          </p>
        )}
        {options.length > 1 && (
          <details className={styles.bgCompare}>
            <summary className={styles.bgCompareSummary}>Compare the {cls.name} choices side by side</summary>
            <div className={styles.pkgCompare} data-testid="class-package-compare">
              {options.map((o) => (
                <div key={o.id} className={styles.pkgCompareCol} aria-current={o.id === option.id ? 'true' : undefined}>
                  <div className={styles.bgCompareHead}>
                    <strong>{o.entries.length === 0 ? `${o.goldGp} GP` : `Package ${o.id}`}</strong>
                    <button
                      type="button"
                      className={styles.bgChoose}
                      aria-pressed={o.id === option.id}
                      aria-label={`Take ${o.entries.length === 0 ? `${o.goldGp} GP` : `Package ${o.id}`}`}
                      onClick={() => onClassOption(o.id)}
                    >
                      {o.id === option.id ? 'Chosen' : 'Take'}
                    </button>
                  </div>
                  <ul className={styles.pkgList}>
                    {o.entries.map((entry) => (
                      <li key={entry}>
                        <EntryText entry={entry} />
                      </li>
                    ))}
                    <li>{o.goldGp} GP</li>
                  </ul>
                </div>
              ))}
            </div>
            <p className={styles.hint}>
              A package is ready to play straight away. Taking the gold instead lets you buy exactly what you
              want below, but you&apos;ll need to know what to buy.
            </p>
          </details>
        )}
      </section>

      <section className={styles.equipBlock} aria-label="Background equipment">
        <h3 className={styles.guidanceTitle}>{background.name} equipment</h3>
        <SegmentedControl
          ariaLabel="Background equipment choice"
          options={[
            { value: 'A', label: 'Equipment Package' },
            { value: 'B', label: `${BACKGROUND_OPTION_B_GOLD} GP` },
          ]}
          value={backgroundChoice}
          onChange={onBackgroundChoice}
        />
        {backgroundChoice === 'A' ? (
          <ul className={styles.pkgList}>
            {background.equipment.packageItems.map((item) => {
              if (pickEntries.includes(item)) {
                return (
                  <li key={item}>
                    <label>
                      {item}:{' '}
                      <select
                        className={styles.selectSmall}
                        aria-label={`Choose ${item}`}
                        value={classPicks[BACKGROUND_PICK_PREFIX + item] ?? ''}
                        onChange={(e) => onClassPick(BACKGROUND_PICK_PREFIX + item, e.target.value)}
                      >
                        <option value="">Choose one…</option>
                        {(entryChoiceOptions(item) ?? []).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>
                );
              }
              if (isSameAsAbove(background, item)) {
                return (
                  <li key={item}>
                    {backgroundTool ? <EntryText entry={backgroundTool} /> : `Your chosen ${item} (pick it on the Background step)`}
                  </li>
                );
              }
              return (
                <li key={item}>
                  <EntryText entry={item} />
                </li>
              );
            })}
            <li>{background.equipment.packageGold} GP</li>
          </ul>
        ) : (
          <p className={styles.hint}>Take {BACKGROUND_OPTION_B_GOLD} GP instead of the package.</p>
        )}
      </section>

      <section className={styles.equipBlock} aria-label="Starting equipment house rules">
        <h3 className={styles.guidanceTitle}>Starting equipment rules</h3>
        <HouseRuleIndicator
          houseRules={{
            mergeStartingDuplicates: startRules.mergeDuplicates,
            sellBackStartingEquipment: startRules.sellBack,
          }}
          only={['mergeStartingDuplicates', 'sellBackStartingEquipment']}
        />
        {onStartRules && (
          <>
            <label className={styles.ruleRow}>
              <input
                type="checkbox"
                checked={startRules.mergeDuplicates}
                aria-label="Merge duplicate starting equipment (house rule)"
                onChange={(e) => onStartRules({ ...startRules, mergeDuplicates: e.target.checked })}
              />
              <span>Merge duplicate starting equipment: drop the background&apos;s duplicate and refund its PHB cost</span>
            </label>
            <label className={styles.ruleRow}>
              <input
                type="checkbox"
                checked={startRules.sellBack}
                aria-label="Sell back starting equipment (house rule)"
                onChange={(e) => onStartRules({ ...startRules, sellBack: e.target.checked })}
              />
              <span>Sell back starting equipment for its PHB cost</span>
            </label>
            <p className={styles.hint}>
              The PHB gives both the class and the background set in full and has no rule for merging them or for
              selling starting gear back, so these are house rules (PHB 2024 &quot;Choose Starting Equipment&quot;).
              Merging is on by default. With a rule off, the book applies.
            </p>
          </>
        )}

        {plan.dropped.length > 0 && (
          <div role="status" aria-label="Merged duplicates" data-testid="equip-merged">
            <strong>Duplicates merged</strong>
            <ul className={styles.cartList} aria-label="Dropped duplicates">
              {plan.dropped.map((d) => (
                <li key={d.key} className={styles.cartRow}>
                  <span>
                    {d.name}
                    {d.quantity > 1 ? ` \u00d7 ${d.quantity}` : ''}: the {background.name} copy was dropped because your{' '}
                    {cls.name} equipment already has it. Refund:
                  </span>
                  <span className={styles.shopCost}>
                    <CalculatedValue label={`${d.name} refund`} breakdown={d.breakdown}>
                      {gpText(d.refundCopper)}
                    </CalculatedValue>
                  </span>
                </li>
              ))}
            </ul>
            <p className={styles.budget}>
              Total refunded:{' '}
              <CalculatedValue label="Duplicate refunds" breakdown={refundsBreakdown(plan)}>
                {gpText(plan.purse.refundCopper)}
              </CalculatedValue>
            </p>
          </div>
        )}
        {plan.keptDuplicates.length > 0 && (
          <ul className={styles.pkgList} role="note" aria-label="Duplicates kept">
            {plan.keptDuplicates.map((k) => (
              <li key={k.name}>{k.note}</li>
            ))}
          </ul>
        )}

        {startRules.sellBack && (
          <>
            <strong>Your starting gear</strong>
            <p className={styles.hint}>
              Sell back any starting item for its PHB price and spend the gold in the shop below. You can undo a
              sale until you finish, as long as you still have the gold to cover it.
            </p>
            {plan.lines.length === 0 && <p className={styles.hint}>Your choices give no starting gear to sell.</p>}
            <ul className={styles.cartList} aria-label="Starting gear to sell back">
              {plan.lines.map((line) => {
                const item = { id: line.key, kind: line.kind, catalogId: line.catalogId, name: line.name, quantity: line.quantity };
                const tip = resolveWeaponTooltip(item) ?? resolveArmorTooltip(item) ?? resolveItemTooltip(item);
                const keep = line.quantity - line.sold;
                const undone = undoSell(plan, line, sellBack);
                return (
                  <li key={line.key} className={styles.cartRow}>
                    <span>
                      <MaybeContentTooltip content={tip} ariaLabel={`About ${line.name}`}>
                        {line.name}
                      </MaybeContentTooltip>
                      {line.quantity > 1 ? ` \u00d7 ${line.quantity}` : ''}
                      {' '}
                      <span className={styles.hint}>
                        ({line.source === 'class' ? cls.name : background.name}
                        {line.sold > 0 ? `, keeping ${keep}, sold ${line.sold}` : ''})
                      </span>
                      {line.unsellableReason && <span className={styles.hint}> {line.unsellableReason}</span>}
                    </span>
                    {line.valueCopper !== undefined && (
                      <span className={styles.shopCost}>
                        {line.sold > 0 ? (
                          line.breakdown ? (
                            <CalculatedValue label={`${line.name} sold for`} breakdown={line.breakdown}>
                              {gpText(line.soldCopper)}
                            </CalculatedValue>
                          ) : null
                        ) : (
                          gpText(line.valueCopper)
                        )}
                      </span>
                    )}
                    {line.valueCopper !== undefined && (
                      <>
                        <button
                          type="button"
                          className={styles.bgChoose}
                          aria-label={`Sell back ${line.step > 1 ? `${line.step} ` : 'one '}${line.name}`}
                          disabled={line.sold >= line.quantity}
                          onClick={() => changeSellBack(sellMore(line, sellBack))}
                        >
                          Sell
                        </button>
                        <button
                          type="button"
                          className={styles.bgChoose}
                          aria-label={`Undo selling ${line.name}`}
                          disabled={undone === undefined}
                          onClick={() => changeSellBack(undone)}
                        >
                          Undo
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {plan.purse.soldCopper > 0 && (
              <p className={styles.budget}>
                Total sold back:{' '}
                <CalculatedValue label="Sold back" breakdown={soldBreakdown(plan)}>
                  {gpText(plan.purse.soldCopper)}
                </CalculatedValue>
              </p>
            )}
          </>
        )}
      </section>

      <section className={styles.equipBlock} aria-label="Trinket">
        <h3 className={styles.guidanceTitle}>Trinket (free)</h3>
        <p className={styles.hint}>
          You can roll once on the Trinkets table to gain a Tiny trinket, a simple item lightly
          touched by mystery (PHB 2024, &quot;Trinkets&quot;). It costs nothing. Or choose one
          if your DM allows.
        </p>
        <div className={styles.trinketRow}>
          <button
            type="button"
            className={styles.rollBtn}
            disabled={trinketRoll !== null}
            onClick={() => onTrinketRoll(rollTrinket(createDefaultRng()).roll)}
          >
            Roll for a trinket (d100)
          </button>
          <select
            className={styles.select}
            aria-label="Choose a trinket"
            value={trinketRoll ?? ''}
            onChange={(e) => onTrinketRoll(e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="">No trinket</option>
            {TRINKETS.map((text, i) => (
              <option key={text} value={i + 1}>
                {i === 99 ? '00' : String(i + 1).padStart(2, '0')}: {text}
              </option>
            ))}
          </select>
        </div>
        {trinketRoll !== null && (
          <p className={styles.budget} role="status">
            Your trinket ({trinketRoll === 100 ? '00' : String(trinketRoll).padStart(2, '0')}):{' '}
            {TRINKETS[trinketRoll - 1]}
          </p>
        )}
      </section>

      <section className={styles.equipBlock} aria-label="Buy your own gear">
        <h3 className={styles.guidanceTitle}>Buy your own gear</h3>
        <p className={styles.hint}>
          Coins from your choices above can be spent right away (PHB 2024, &quot;Choose Starting
          Equipment&quot;). Prices are the book prices. Armor you are trained in is worn
          automatically when you finish.
        </p>
        <p className={styles.budget} role="status" aria-live="polite">
          Gold left:{' '}
          <CalculatedValue label="Gold remaining" breakdown={breakdown}>
            {gpText(remainingCopper)}
          </CalculatedValue>{' '}
          <span className={styles.hint}>
            of {gpText(budgetCopper)} (spent {gpText(spentCopper)})
          </span>
        </p>

        {carriedCharacter && (
          <p className={styles.budget} data-testid="equip-carried">
            <CarriedWeight character={carriedCharacter} />
          </p>
        )}

        {flagged.length > 0 && (
          <div className={styles.warnPanel} role="alert" aria-label="Purchases you may not be able to use well">
            <strong>
              <TriangleAlert size={16} aria-hidden="true" /> You may not get much use from{' '}
              {flagged.length === 1 ? 'this purchase' : 'these purchases'}
            </strong>
            <ul>
              {flagged.map(({ entry, warnings }) => (
                <li key={entry.key}>
                  <strong>{entry.name}:</strong> {warnings.join(' ')}
                </li>
              ))}
            </ul>
            <p className={styles.hint}>
              You can still buy them. A feat, a species trait, or your DM may change things.
            </p>
          </div>
        )}

        {cartLines.length > 0 && (
          <ul className={styles.cartList} aria-label="Your purchases">
            {cartLines.map(({ entry, count }) => (
              <li key={entry.key} className={styles.cartRow}>
                <span>
                  {entry.name} × {count}
                </span>
                <span className={styles.shopCost}>{gpText(gpToCopper(entry.costGp) * count)}</span>
                <button
                  type="button"
                  className={styles.stepBtn}
                  aria-label={`Remove one ${entry.name}`}
                  onClick={() => onCartChange(entry.key, -1)}
                >
                  −
                </button>
              </li>
            ))}
          </ul>
        )}

        <SegmentedControl
          ariaLabel="Shop section"
          options={(Object.keys(SECTION_LABEL) as ShopSection[]).map((s) => ({
            value: s,
            label: SECTION_LABEL[s],
          }))}
          value={section}
          onChange={setSection}
        />
        <input
          className={styles.textInput}
          type="search"
          placeholder="Search items…"
          aria-label="Search shop"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ul className={styles.shopList} aria-label={`${SECTION_LABEL[section]} for sale`}>
          {visible.map((entry) => {
            const owned = cart[entry.key] ?? 0;
            const warnings = warningsFor(entry);
            const canAfford = gpToCopper(entry.costGp) <= remainingCopper;
            return (
              <li key={entry.key} className={styles.shopRow}>
                <div className={styles.shopInfo}>
                  <span className={styles.shopName}>
                    {entry.name}
                    {warnings.length > 0 && (
                      <ContentTooltip
                        content={warningContent(entry.name, warnings)}
                        ariaLabel={`Heads up about ${entry.name}`}
                        className={styles.warnBadge}
                      >
                        <TriangleAlert size={14} aria-hidden="true" /> May not suit a {cls.name}
                      </ContentTooltip>
                    )}
                  </span>
                  <span className={styles.hint}>
                    {entry.detail} · {entry.weightLb} lb
                  </span>
                </div>
                <span className={styles.shopCost}>{gpText(gpToCopper(entry.costGp))}</span>
                <div className={styles.shopButtons}>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    aria-label={`Remove one ${entry.name}`}
                    disabled={owned === 0}
                    onClick={() => onCartChange(entry.key, -1)}
                  >
                    −
                  </button>
                  <span className={styles.shopCount} aria-label={`${entry.name} owned`}>
                    {owned}
                  </span>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    aria-label={`Buy one ${entry.name}`}
                    disabled={!canAfford}
                    onClick={() => onCartChange(entry.key, 1)}
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
          {visible.length === 0 && <li className={styles.hint}>Nothing matches that search.</li>}
        </ul>
      </section>
    </>
  );
}
