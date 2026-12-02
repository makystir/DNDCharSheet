/**
 * Poisons, Contagions, Environment and Fear panels of the DM Reference page (DMG 2024 ch. 3).
 * Text and numbers come from src/data/dmg-reference.ts, as printed. Prices are shown as printed (no conversion).
 */
import { useMemo, useState } from 'react';
import {
  CONTAGION_REST,
  CONTAGION_SOURCE,
  DMG_CONTAGIONS,
  DMG_ENVIRONMENTAL_EFFECTS,
  DMG_POISONS,
  ENVIRONMENT_SOURCE,
  FEAR_EFFECTS_TEXT,
  FEAR_SOURCE,
  HARVESTING_POISON,
  MENTAL_STRESS_TEXT,
  POISON_SOURCE,
  POISON_TYPES,
  PROLONGED_EFFECTS,
  SAMPLE_FEAR_DCS,
  SAMPLE_MENTAL_STRESS,
  type PoisonType,
} from '../../data/dmg-reference';
import {
  contagionText,
  environmentText,
  filterContagions,
  filterEnvironment,
  filterPoisons,
  poisonText,
  priceLabel,
  type PoisonTypeFilter,
} from '../../logic/dm-reference';
import { Card } from '../shared/Card';
import type { DmApi } from './dmApi';
import { EntryActions, RefTableView, SearchRow } from './ReferenceParts';
import pr from './prices.module.css';
import styles from './dm.module.css';

interface PanelProps {
  dm: DmApi;
  onNotify: (text: string) => void;
}

export function PoisonsPanel({ dm, onNotify }: PanelProps) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<PoisonTypeFilter>('');
  const shown = useMemo(() => filterPoisons(DMG_POISONS, query, type), [query, type]);
  return (
    <div>
      <p className={styles.muted}>{POISON_SOURCE}. Prices are the suggested price for a single dose.</p>
      <div className={pr.filters}>
        <label className={`${styles.field} ${pr.grow}`}>
          <span className={styles.fieldLabel}>Search poisons</span>
          <input className={styles.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Type</span>
          <select className={styles.input} value={type} onChange={(e) => setType(e.target.value as PoisonType | '')}>
            <option value="">All types</option>
            {POISON_TYPES.map((t) => (
              <option key={t.type} value={t.type}>
                {t.type}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className={styles.muted} aria-live="polite" data-testid="result-count">
        {shown.length === 0 ? 'No matches.' : `${shown.length} shown.`}
      </p>
      {shown.map((p) => (
        <Card key={p.id}>
          <h2 className={styles.pageTitle}>
            {p.name} ({priceLabel(p.priceGp)})
          </h2>
          <p className={styles.muted}>{p.type} Poison</p>
          <p>{p.text}</p>
          <EntryActions dm={dm} onNotify={onNotify} name={p.name} text={poisonText(p)} />
        </Card>
      ))}
      <Card>
        <h2 className={styles.pageTitle}>Poison types</h2>
        {POISON_TYPES.map((t) => (
          <p key={t.type}>
            <strong>{t.type}.</strong> {t.text}
          </p>
        ))}
        <h2 className={styles.pageTitle}>Harvesting poison</h2>
        <p>{HARVESTING_POISON}</p>
      </Card>
    </div>
  );
}

export function ContagionsPanel({ dm, onNotify }: PanelProps) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterContagions(DMG_CONTAGIONS, query), [query]);
  return (
    <div>
      <p className={styles.muted}>{CONTAGION_SOURCE}. The book says to feel free to alter the DCs and effects to suit your campaign.</p>
      <Card>
        <h2 className={styles.pageTitle}>Rest and recuperation</h2>
        <p>{CONTAGION_REST}</p>
      </Card>
      <SearchRow query={query} onQuery={setQuery} label="Search contagions" count={shown.length} />
      {shown.map((c) => (
        <Card key={c.id}>
          <h2 className={styles.pageTitle}>{c.name}</h2>
          <p className={styles.muted}>Magical Contagion</p>
          {c.text.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <EntryActions dm={dm} onNotify={onNotify} name={c.name} text={contagionText(c)} />
        </Card>
      ))}
    </div>
  );
}

export function EnvironmentPanel({ dm, onNotify }: PanelProps) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterEnvironment(DMG_ENVIRONMENTAL_EFFECTS, query), [query]);
  return (
    <div>
      <p className={styles.muted}>{ENVIRONMENT_SOURCE}, including the printed Planar Effects.</p>
      <SearchRow query={query} onQuery={setQuery} label="Search environmental effects" count={shown.length} />
      {shown.map((e) => (
        <Card key={e.id}>
          <h2 className={styles.pageTitle}>{e.name}</h2>
          {e.group === 'planar' && <p className={styles.muted}>Planar effect</p>}
          {e.text.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <EntryActions dm={dm} onNotify={onNotify} name={e.name} text={environmentText(e)} />
        </Card>
      ))}
    </div>
  );
}

export function FearPanel({ dm, onNotify }: PanelProps) {
  const fearText = [...FEAR_EFFECTS_TEXT, SAMPLE_FEAR_DCS.caption, ...SAMPLE_FEAR_DCS.rows.map((r) => `DC ${r[1]}: ${r[0]}`)].join('\n');
  const stressText = [
    ...MENTAL_STRESS_TEXT,
    SAMPLE_MENTAL_STRESS.caption,
    ...SAMPLE_MENTAL_STRESS.rows.map((r) => `DC ${r[1]}, ${r[2]} Psychic: ${r[0]}`),
    ...PROLONGED_EFFECTS,
  ].join('\n');
  return (
    <div>
      <p className={styles.muted}>{FEAR_SOURCE}. Discuss these rules with your players at the start of the campaign.</p>
      <Card>
        <h2 className={styles.pageTitle}>Fear effects</h2>
        {FEAR_EFFECTS_TEXT.slice(0, 1).map((p) => (
          <p key={p}>{p}</p>
        ))}
        <RefTableView table={SAMPLE_FEAR_DCS} />
        {FEAR_EFFECTS_TEXT.slice(1, 3).map((p) => (
          <p key={p}>{p}</p>
        ))}
        <ul>
          {FEAR_EFFECTS_TEXT.slice(3).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <EntryActions dm={dm} onNotify={onNotify} name="Fear effects" text={fearText} />
      </Card>
      <Card>
        <h2 className={styles.pageTitle}>Mental stress effects</h2>
        {MENTAL_STRESS_TEXT.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <RefTableView table={SAMPLE_MENTAL_STRESS} />
        {PROLONGED_EFFECTS.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <EntryActions dm={dm} onNotify={onNotify} name="Mental stress effects" text={stressText} />
      </Card>
    </div>
  );
}
