import { useMemo, useRef, useState } from 'react';
import { ARMOR_LIST } from '../../data/armor';
import { EQUIPMENT_LIST } from '../../data/equipment';
import { WEAPON_LIST } from '../../data/weapons';
import { awardIdFromUuid } from '../../logic/dm-awards';
import {
  coinText,
  encodeCoinCode,
  encodeGearCode,
  gearLineText,
  MAX_COIN_PER_TYPE,
  MAX_GEAR_LINES,
  MAX_GEAR_NAME,
  MAX_GEAR_QUANTITY,
  MAX_GEAR_WEIGHT_LB,
  MAX_LOOT_LABEL,
  type GearLine,
} from '../../logic/dm-loot-codes';
import { ZERO_CURRENCY, type CurrencyAmount } from '../../logic/currency';
import styles from './dm.module.css';
interface Props {
  onNotify: (text: string) => void;
}
const COINS: { key: keyof CurrencyAmount; label: string }[] = [
  { key: 'pp', label: 'Platinum (PP)' },
  { key: 'gp', label: 'Gold (GP)' },
  { key: 'ep', label: 'Electrum (EP)' },
  { key: 'sp', label: 'Silver (SP)' },
  { key: 'cp', label: 'Copper (CP)' },
];
interface CatalogChoice {
  kind: 'weapon' | 'armor' | 'equipment';
  id: string;
  name: string;
}
const CATALOG: CatalogChoice[] = [
  ...WEAPON_LIST.map((w) => ({ kind: 'weapon' as const, id: w.id, name: w.name })),
  ...ARMOR_LIST.map((a) => ({ kind: 'armor' as const, id: a.id, name: a.name })),
  ...EQUIPMENT_LIST.map((e) => ({ kind: 'equipment' as const, id: e.id, name: e.name })),
];
/** A code box with a Copy button (shared by the coin and the gear code). */
function CodeOut({ code, label, onNotify }: { code: string; label: string; onNotify: (t: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      onNotify('Code copied');
    } catch {
      onNotify('Select the code and copy it by hand');
      ref.current?.select();
    }
  };
  return (
    <>
      <textarea
        ref={ref}
        className={`${styles.textarea} ${styles.textareaShort}`}
        readOnly
        rows={2}
        value={code}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button type="button" className={styles.btn} onClick={() => void copy()}>
        Copy code
      </button>
    </>
  );
}
/**
 * Coin and gear codes for the Treasure page (improvement program A3). The DM types an amount of coin, or picks
 * ordinary gear from the app's catalog (or types a custom item), and copies a code that the player pastes into
 * Redeem code on the Loot card. Each code carries a one-use id, so a player cannot redeem the same code twice.
 * Splitting a hoard stays a table decision (the books give no split rule): the DM makes one code per share.
 */
export function LootCodesPanel({ onNotify }: Props) {
  const [coins, setCoins] = useState<Record<keyof CurrencyAmount, string>>({ pp: '', gp: '', ep: '', sp: '', cp: '' });
  const [coinLabel, setCoinLabel] = useState('');
  const [coinCode, setCoinCode] = useState<string | null>(null);
  const [coinError, setCoinError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<GearLine[]>([]);
  const [customName, setCustomName] = useState('');
  const [customWeight, setCustomWeight] = useState('');
  const [gearLabel, setGearLabel] = useState('');
  const [gearCode, setGearCode] = useState<string | null>(null);
  const [gearError, setGearError] = useState<string | null>(null);
  const matches = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return CATALOG.filter((c) => words.every((w) => c.name.toLowerCase().includes(w))).slice(0, 8);
  }, [search]);
  const amounts = (): CurrencyAmount => {
    const out: CurrencyAmount = { ...ZERO_CURRENCY };
    for (const c of COINS) {
      const n = Math.trunc(Number(coins[c.key]));
      out[c.key] = Number.isFinite(n) && n > 0 ? Math.min(n, MAX_COIN_PER_TYPE) : 0;
    }
    return out;
  };
  const makeCoin = async () => {
    const amount = amounts();
    const r = await encodeCoinCode({ id: awardIdFromUuid(crypto.randomUUID()), label: coinLabel, coins: amount });
    if (!r.ok) {
      setCoinCode(null);
      setCoinError(r.error);
      return;
    }
    setCoinError(null);
    setCoinCode(r.code);
    onNotify(`Coin code created for ${coinText(amount)}`);
  };
  const addLine = (line: GearLine) => {
    if (lines.length >= MAX_GEAR_LINES) {
      setGearError(`A gear code holds at most ${MAX_GEAR_LINES} items.`);
      return;
    }
    setGearError(null);
    setGearCode(null);
    setLines((prev) => {
      const same = prev.findIndex((l) =>
        line.kind === 'custom'
          ? l.kind === 'custom' && l.name === line.name && l.weightLb === line.weightLb
          : l.kind !== 'custom' && l.kind === line.kind && l.catalogId === line.catalogId,
      );
      if (same < 0) return [...prev, line];
      return prev.map((l, i) => (i === same ? { ...l, quantity: Math.min(MAX_GEAR_QUANTITY, l.quantity + line.quantity) } : l));
    });
  };
  const addCustom = () => {
    const name = customName.trim();
    if (name === '') {
      setGearError('Give the custom item a name.');
      return;
    }
    const w = Number(customWeight);
    addLine({ kind: 'custom', name: name.slice(0, MAX_GEAR_NAME), weightLb: Number.isFinite(w) && w > 0 ? Math.min(w, MAX_GEAR_WEIGHT_LB) : 0, quantity: 1 });
    setCustomName('');
    setCustomWeight('');
  };
  const setQuantity = (index: number, raw: string) => {
    const q = Math.trunc(Number(raw));
    if (!Number.isFinite(q)) return;
    setGearCode(null);
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, quantity: Math.min(MAX_GEAR_QUANTITY, Math.max(1, q)) } : l)));
  };
  const makeGear = async () => {
    const r = await encodeGearCode({ id: awardIdFromUuid(crypto.randomUUID()), label: gearLabel, lines });
    if (!r.ok) {
      setGearCode(null);
      setGearError(r.error);
      return;
    }
    setGearError(null);
    setGearCode(r.code);
    onNotify('Gear code created');
  };
  const anyCoin = COINS.some((c) => amounts()[c.key] > 0);
  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        A player pastes the code in Redeem code on the Loot card of their Inventory page. Each code works once per character. Split a hoard
        yourself: make one code for each share.
      </p>
      <div className={styles.stack} role="group" aria-label="Coin code">
        <h3>Coin code</h3>
        <div className={styles.formGrid}>
          {COINS.map((c) => (
            <label key={c.key} className={styles.field}>
              <span className={styles.fieldLabel}>{c.label}</span>
              <input
                className={styles.input}
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_COIN_PER_TYPE}
                value={coins[c.key]}
                onChange={(e) => {
                  setCoins({ ...coins, [c.key]: e.target.value });
                  setCoinCode(null);
                }}
              />
            </label>
          ))}
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Label (optional)</span>
            <input className={styles.input} value={coinLabel} maxLength={MAX_LOOT_LABEL} placeholder="e.g. Crypt hoard share" onChange={(e) => setCoinLabel(e.target.value)} />
          </label>
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.btnPrimary} onClick={() => void makeCoin()} disabled={!anyCoin}>
            Create coin code
          </button>
        </div>
        {coinError && (
          <p role="alert" className={styles.error}>
            {coinError}
          </p>
        )}
        {coinCode && <CodeOut code={coinCode} label="Coin code" onNotify={onNotify} />}
      </div>
      <div className={styles.stack} role="group" aria-label="Gear code">
        <h3>Gear code</h3>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Search the gear catalog</span>
          <input className={styles.input} value={search} placeholder="e.g. rope, longsword, chain mail" onChange={(e) => setSearch(e.target.value)} />
        </label>
        {matches.length > 0 && (
          <ul aria-label="Catalog matches">
            {matches.map((m) => (
              <li key={`${m.kind}-${m.id}`}>
                <button type="button" className={styles.btn} onClick={() => addLine({ kind: m.kind, catalogId: m.id, quantity: 1 })}>
                  Add {m.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.row}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Custom item name</span>
            <input className={styles.input} value={customName} maxLength={MAX_GEAR_NAME} onChange={(e) => setCustomName(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Weight (lb, optional)</span>
            <input className={styles.input} type="number" min={0} max={MAX_GEAR_WEIGHT_LB} value={customWeight} onChange={(e) => setCustomWeight(e.target.value)} />
          </label>
          <button type="button" className={`${styles.btn} ${styles.alignEnd}`} onClick={addCustom}>
            Add custom item
          </button>
        </div>
        {lines.length > 0 && (
          <ul aria-label="Items in this code">
            {lines.map((l, i) => (
              <li key={`${i}-${gearLineText({ ...l, quantity: 1 })}`}>
                <label className={styles.row}>
                  <span>{gearLineText({ ...l, quantity: 1 })}, quantity</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={1}
                    max={MAX_GEAR_QUANTITY}
                    value={l.quantity}
                    aria-label={`Quantity of ${gearLineText({ ...l, quantity: 1 })}`}
                    onChange={(e) => setQuantity(i, e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => {
                    setGearCode(null);
                    setLines((prev) => prev.filter((_, n) => n !== i));
                  }}
                >
                  Remove {gearLineText({ ...l, quantity: 1 })}
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Label (optional)</span>
          <input className={styles.input} value={gearLabel} maxLength={MAX_LOOT_LABEL} placeholder="e.g. From the armoury" onChange={(e) => setGearLabel(e.target.value)} />
        </label>
        <div className={styles.row}>
          <button type="button" className={styles.btnPrimary} onClick={() => void makeGear()} disabled={lines.length === 0}>
            Create gear code
          </button>
        </div>
        {gearError && (
          <p role="alert" className={styles.error}>
            {gearError}
          </p>
        )}
        {gearCode && <CodeOut code={gearCode} label="Gear code" onNotify={onNotify} />}
      </div>
    </div>
  );
}
