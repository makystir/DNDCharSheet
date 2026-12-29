import { useState } from 'react';
import { Hammer } from 'lucide-react';
import type { Character } from '../../types/character';
import {
  CRAFTING_SOURCE,
  MAX_CRAFTERS,
  POTION_OF_HEALING_CRAFT,
  SPELL_SCROLL_COSTS,
  craftableItems,
  craftingDays,
  craftingEnabled,
  craftingMaterials,
} from '../../logic/crafting';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import styles from '../dm/dm.module.css';

export interface CraftingCardProps {
  character: Character;
}

/**
 * Crafting (backlog B2): PHB 2024 "Crafting Equipment" for a character's own gear. Shown on Inventory only while the
 * Crafting house rule is on (Settings). It reads the purchase price from the catalog and shows the raw materials and
 * days; nothing is spent or changed on the sheet.
 */
export function CraftingCard({ character }: CraftingCardProps) {
  const [itemId, setItemId] = useState('');
  const [crafters, setCrafters] = useState('1');
  if (!craftingEnabled(character)) return null;
  const items = craftableItems(character);
  const item = items.find((i) => i.id === itemId);
  return (
    <Card id="inventory-section-crafting">
      <SectionHeader icon={Hammer} title="Crafting" />
      <div className={styles.stack} data-testid="crafting-card">
        <p className={styles.muted}>
          To craft a nonmagical item you need the required tool and proficiency with it, raw materials worth half its
          price (rounded down), and time: its price in GP divided by 10 days of 8 hours (a fraction rounds up to a day).
          The tool for an item is listed in the Tools section of the PHB; if it is not listed, your DM assigns it. Anyone
          who helps must also have proficiency with the tool. The days need not be consecutive. {CRAFTING_SOURCE}.
        </p>
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldMd}`}>
            <span className={styles.fieldLabel}>Item to craft</span>
            <select className={styles.input} value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">Choose an item you carry</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.costGp} GP)
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Characters working on it</span>
            <input
              className={styles.input}
              type="number"
              min={1}
              max={MAX_CRAFTERS}
              value={crafters}
              onChange={(e) => setCrafters(e.target.value)}
            />
          </label>
        </div>
        {items.length === 0 && <p className={styles.muted}>No priced catalog items in your inventory yet.</p>}
        {item && (
          <p data-testid="crafting-result">
            {item.name}: raw materials{' '}
            <CalculatedValue label="Raw materials (GP)" breakdown={craftingMaterials(item.costGp)} />
            {' GP, time '}
            <CalculatedValue label="Crafting time (days)" breakdown={craftingDays(item.costGp, Number(crafters))} />
            {' days. The book does not say how to round days shared among crafters; your DM decides.'}
          </p>
        )}
        <p className={styles.muted}>
          Potion of Healing (PHB 2024 &quot;Brewing Potions of Healing&quot;, p. 233): proficiency with the{' '}
          {POTION_OF_HEALING_CRAFT.tool}, {POTION_OF_HEALING_CRAFT.materialsGp} GP of raw material, {POTION_OF_HEALING_CRAFT.days} day
          (8 hours of work).
        </p>
        <table className={styles.table} aria-label="Spell scroll costs">
          <caption>Spell scroll costs (PHB 2024 p. 233). Needs Arcana or Calligrapher&apos;s Tools and the spell prepared on each day.</caption>
          <thead>
            <tr>
              <th>Spell level</th>
              <th>Time</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {SPELL_SCROLL_COSTS.map((r) => (
              <tr key={r.level}>
                <td>{r.level === 0 ? 'Cantrip' : r.level}</td>
                <td>{r.days} {r.days === 1 ? 'day' : 'days'}</td>
                <td>{r.costGp.toLocaleString('en-US')} GP</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}