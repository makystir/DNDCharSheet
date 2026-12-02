/**
 * Hazards and Traps panels of the DM Reference page (DMG 2024 ch. 3, "Hazards" pp.76-79 and "Traps" pp.100-103).
 * Text, DCs and damage are as printed; the Building a Trap table is shown for reference and nothing is generated from it.
 */
import { useMemo, useState } from 'react';
import { DMG_HAZARDS, HAZARD_SOURCE } from '../../data/dmg-hazards';
import { BUILDING_A_TRAP, DMG_TRAPS, TRAP_SOURCE } from '../../data/dmg-traps';
import { bandsLabel, filterHazards, filterTraps, hazardText, trapText, type SeverityFilter } from '../../logic/dm-reference';
import { Card } from '../shared/Card';
import type { DmApi } from './dmApi';
import { EntryActions, RefTableView, SearchRow } from './ReferenceParts';
import styles from './dm.module.css';

interface PanelProps {
  dm: DmApi;
  onNotify: (text: string) => void;
}

export function HazardsPanel({ dm, onNotify }: PanelProps) {
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState<SeverityFilter>('');
  const shown = useMemo(() => filterHazards(DMG_HAZARDS, query, severity), [query, severity]);
  return (
    <div>
      <p className={styles.muted}>{HAZARD_SOURCE}. Text condensed; DCs, damage and sizes as printed.</p>
      <SearchRow query={query} onQuery={setQuery} label="Search hazards" severity={{ value: severity, onChange: (v) => setSeverity(v as SeverityFilter) }} count={shown.length} />
      {shown.map((h) => (
        <Card key={h.id}>
          <h2 className={styles.pageTitle}>{h.name}</h2>
          <p className={styles.muted}>{bandsLabel('Hazard', h.bands)}</p>
          {h.text.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {h.scaleText && <p>At Higher Levels. {h.scaleText}</p>}
          {h.scale && <RefTableView table={h.scale} />}
          <EntryActions dm={dm} onNotify={onNotify} name={h.name} text={hazardText(h)} combatantKind="Hazard" />
        </Card>
      ))}
    </div>
  );
}

export function TrapsPanel({ dm, onNotify }: PanelProps) {
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState<SeverityFilter>('');
  const shown = useMemo(() => filterTraps(DMG_TRAPS, query, severity), [query, severity]);
  return (
    <div>
      <p className={styles.muted}>{TRAP_SOURCE}. Text condensed; DCs, damage and sizes as printed.</p>
      <SearchRow query={query} onQuery={setQuery} label="Search traps" severity={{ value: severity, onChange: (v) => setSeverity(v as SeverityFilter) }} count={shown.length} />
      {shown.map((t) => (
        <Card key={t.id}>
          <h2 className={styles.pageTitle}>{t.name}</h2>
          <p className={styles.muted}>{bandsLabel('Trap', t.bands)}</p>
          <p>
            <strong>Trigger:</strong> {t.trigger}
          </p>
          <p>
            <strong>Duration:</strong> {t.duration}
          </p>
          {t.text.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {t.parts.map((p) => (
            <p key={p.heading}>
              <strong>{p.heading}.</strong> {p.text}
            </p>
          ))}
          {t.scaleText && <p>At Higher Levels. {t.scaleText}</p>}
          {t.scale && <RefTableView table={t.scale} />}
          <EntryActions dm={dm} onNotify={onNotify} name={t.name} text={trapText(t)} combatantKind="Trap" />
        </Card>
      ))}
      <Card>
        <h2 className={styles.pageTitle}>Building your own traps</h2>
        <p>
          Use the Building a Trap table for the total damage by level and severity. If the trap also applies a condition, consider reducing the damage. Use the
          attack bonus or save DC columns as the trap needs.
        </p>
        <RefTableView table={BUILDING_A_TRAP} />
      </Card>
    </div>
  );
}
