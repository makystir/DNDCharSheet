/**
 * DM Reference page: look-up shelves from the DMG 2024 (hazards, traps; more tabs are added by later slices).
 * Static data only: nothing here is stored in DM data unless a button copies it into a note or an encounter.
 */
import { useState } from 'react';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import type { DmApi } from './dmApi';
import { HazardsPanel, TrapsPanel } from './HazardsTrapsPanel';
import styles from './dm.module.css';

const TABS = [
  { id: 'hazards', label: 'Hazards' },
  { id: 'traps', label: 'Traps' },
] as const;
type RefTab = (typeof TABS)[number]['id'];

interface ReferencePageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
}

export function ReferencePage({ dm, onNotify }: ReferencePageProps) {
  const [tab, setTab] = useState<RefTab>('hazards');
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Reference</h1>
      </div>
      <AccessibleTabs ariaLabel="Reference shelf" idBase="dm-ref" groups={[{ tabs: TABS.map((t) => ({ id: t.id, label: t.label })) }]} value={tab} onChange={setTab} />
      <div role="tabpanel" id={panelIdFor('dm-ref', tab)} aria-labelledby={tabIdFor('dm-ref', tab)}>
        {tab === 'hazards' && <HazardsPanel dm={dm} onNotify={onNotify} />}
        {tab === 'traps' && <TrapsPanel dm={dm} onNotify={onNotify} />}
      </div>
    </div>
  );
}
