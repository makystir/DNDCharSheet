import { useRef, useState } from 'react';
import { Gem } from 'lucide-react';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { newCharacterId } from '../../storage/character-store';
import type { InventoryItem } from '../../types/character';
import { decodeItemCode, inventoryItemFromCode, previewItem } from '../../logic/dm-item-codes';
import {
  codeKind,
  customItemSummary,
  decodeCustomItemCode,
  hasSameItem,
  inventoryItemFromCustom,
} from '../../logic/dm-custom-codes';
import { decodeHandoutCode, inventoryItemFromHandout } from '../../logic/dm-handouts';
import styles from './InventoryPage.module.css';

export interface ItemRedeemCardProps {
  /** Adds the item built from a checked code to the inventory (one change, nothing else touched). */
  onAdd: (item: InventoryItem) => void;
  /** The current inventory, to warn when the same item was already added from a code. */
  inventory?: InventoryItem[];
}

interface Preview {
  name: string;
  summary: string;
  extra: string[];
  description: string;
  source: string;
  item: InventoryItem;
}

/** Turn a checked code into what the player sees and the inventory entry it adds. */
async function check(text: string): Promise<{ ok: true; preview: Preview } | { ok: false; error: string }> {
  const kind = codeKind(text);
  if (kind === 'citem') {
    const d = await decodeCustomItemCode(text);
    if (!d.ok) return d;
    const item = inventoryItemFromCustom(d.item, newCharacterId());
    const extra: string[] = [];
    if (d.item.charges !== undefined) extra.push(`Charges: ${d.item.charges}${d.item.recharge ? ` (${d.item.recharge})` : ''}`);
    if (d.item.weightLb !== undefined) extra.push(`Weight: ${d.item.weightLb} lb.`);
    if (d.item.valueGp !== undefined) extra.push(`Value: ${d.item.valueGp} GP`);
    return {
      ok: true,
      preview: { name: d.item.name, summary: customItemSummary(d.item), extra, description: d.item.description, source: 'Custom magic item from your DM', item },
    };
  }
  if (kind === 'hand') {
    const d = await decodeHandoutCode(text);
    if (!d.ok) return d;
    return {
      ok: true,
      preview: { name: d.handout.title, summary: 'Handout (no weight)', extra: [], description: d.handout.text, source: 'Handout from your DM', item: inventoryItemFromHandout(d.handout, newCharacterId()) },
    };
  }
  const d = await decodeItemCode(text);
  if (!d.ok) {
    return { ok: false, error: kind === null && d.code === 'not-item' ? 'This is not a DM code. DM codes start with ITEM-, CITEM- or HAND-.' : d.error };
  }
  const pv = previewItem(d.payload);
  return {
    ok: true,
    preview: {
      name: pv.name,
      summary: `${pv.typeDetail ? `${pv.category} (${pv.typeDetail})` : pv.category}, ${pv.rarity}. ${pv.attunement}.`,
      extra: [],
      description: pv.description,
      source: pv.source,
      item: inventoryItemFromCode(d.payload, newCharacterId()),
    },
  };
}

/** Paste a DM's code (a catalog item, a custom item or a handout), preview it, and add it to the inventory. */
export function ItemRedeemCard({ onAdd, inventory }: ItemRedeemCardProps) {
  const [text, setTextRaw] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  // Editing the text invalidates any earlier Check, so Add can never use a stale item.
  const latestText = useRef('');

  const setText = (v: string) => {
    latestText.current = v;
    setTextRaw(v);
    setPreview(null);
    setError(null);
    setResult(null);
  };

  const runCheck = async () => {
    setResult(null);
    const checked = text;
    const r = await check(checked);
    if (latestText.current !== checked) return;
    if (!r.ok) {
      setPreview(null);
      setError(r.error);
      return;
    }
    setError(null);
    setPreview(r.preview);
  };

  const add = () => {
    if (!preview) return;
    onAdd(preview.item);
    setResult(`${preview.name} added to your inventory.`);
    setPreview(null);
    latestText.current = '';
    setTextRaw('');
  };

  const duplicate = preview !== null && hasSameItem(inventory, preview.item);

  return (
    <Card>
      <SectionHeader icon={Gem} title="DM item code" />
      <div className={styles.customEditRow}>
        <label className={styles.customEditLabel} htmlFor="item-code-input">
          Paste an item code
        </label>
        <textarea
          id="item-code-input"
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="ITEM-..., CITEM-... or HAND-..."
          style={{ width: '100%' }}
        />
        <div>
          <button type="button" onClick={() => void runCheck()}>
            Check
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" style={{ margin: '8px 0 0' }}>
          {error}
        </p>
      )}
      {result && <p role="status">{result}</p>}
      {preview && (
        <div data-testid="item-preview">
          <p style={{ margin: 0 }}>
            <strong>{preview.name}</strong>
          </p>
          <p style={{ margin: 0 }}>{preview.summary}</p>
          {preview.extra.map((l) => (
            <p key={l} style={{ margin: 0 }}>
              {l}
            </p>
          ))}
          {preview.description.split('\n').map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <p style={{ margin: 0 }}>Source: {preview.source}</p>
          {duplicate && (
            <p role="note" style={{ margin: '8px 0 0' }}>
              Your inventory already has this item from a code. Add it again only if your DM gave you a second one.
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" onClick={add}>
              {duplicate ? 'Add another' : 'Add to inventory'}
            </button>
            <button type="button" onClick={() => setPreview(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
