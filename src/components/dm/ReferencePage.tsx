/**
 * DM Reference page: look-up shelves from the DMG 2024 (hazards, traps, poisons, contagions, environmental effects, fear and
 * mental stress, travel, magic items and crafting), plus Group patrons (Tasha's ch.2) while that optional rule is on.
 * Static data only: nothing here is stored in DM data unless a button copies it into a note or an encounter.
 */
import { useState } from 'react';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { rulesOf } from '../../logic/dm-rules';
import { HazardsPanel, TrapsPanel } from './HazardsTrapsPanel';
import { TravelPanel } from './TravelPanel';
import { CraftingPanel, MagicItemsPanel } from './MagicItemsPanel';
import { PatronsPanel } from './PatronsPanel';
import { ContagionsPanel, EnvironmentPanel, FearPanel, PoisonsPanel } from './LookupPanels';
import styles from './dm.module.css';
type RefTab = 'hazards' | 'traps' | 'poisons' | 'contagions' | 'environment' | 'fear' | 'travel' | 'magic' | 'crafting' | 'patrons';
const TABS: { id: RefTab; label: string }[] = [
  { id: 'hazards', label: 'Hazards' },
  { id: 'traps', label: 'Traps' },
  { id: 'poisons', label: 'Poisons' },
  { id: 'contagions', label: 'Contagions' },
  { id: 'environment', label: 'Environment' },
  { id: 'fear', label: 'Fear and stress' },
  { id: 'travel', label: 'Travel' },
  { id: 'magic', label: 'Magic item lookup' },
  { id: 'crafting', label: 'Item values and crafting' },
  { id: 'patrons', label: 'Group patrons' },
];
/** The categories the shelf is split into (the tab ids are unchanged). Group patrons joins Items while its rule is on. */
const CATEGORIES: { label: string; ids: RefTab[] }[] = [
  { label: 'Dangers', ids: ['hazards', 'traps', 'poisons', 'contagions'] },
  { label: 'Journeys and the mind', ids: ['environment', 'fear', 'travel'] },
  { label: 'Items and patrons', ids: ['magic', 'crafting', 'patrons'] },
];
interface ReferencePageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
}
export function ReferencePage({ dm, onNotify }: ReferencePageProps) {
  const [chosen, setTab] = useState<RefTab>('hazards');
  const patronsOn = rulesOf(activeCampaign(dm.data)).patrons;
  const shown = (id: RefTab) => id !== 'patrons' || patronsOn;
  const groups = CATEGORIES.map((c) => ({ label: c.label, tabs: c.ids.filter(shown).map((id) => ({ id, label: TABS.find((t) => t.id === id)?.label ?? id })) }));
  // Turning the rule off while its tab is open falls back to the first tab.
  const tab: RefTab = chosen === 'patrons' && !patronsOn ? 'hazards' : chosen;
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Reference</h1>
      </div>
      <AccessibleTabs ariaLabel="Reference shelf" idBase="dm-ref" groups={groups} value={tab} onChange={setTab} />
      <div role="tabpanel" id={panelIdFor('dm-ref', tab)} aria-labelledby={tabIdFor('dm-ref', tab)}>
        {tab === 'hazards' && <HazardsPanel dm={dm} onNotify={onNotify} />}
        {tab === 'traps' && <TrapsPanel dm={dm} onNotify={onNotify} />}
        {tab === 'poisons' && <PoisonsPanel dm={dm} onNotify={onNotify} />}
        {tab === 'contagions' && <ContagionsPanel dm={dm} onNotify={onNotify} />}
        {tab === 'environment' && <EnvironmentPanel dm={dm} onNotify={onNotify} />}
        {tab === 'fear' && <FearPanel dm={dm} onNotify={onNotify} />}
        {tab === 'travel' && <TravelPanel dm={dm} onNotify={onNotify} />}
        {tab === 'magic' && <MagicItemsPanel dm={dm} onNotify={onNotify} />}
        {tab === 'crafting' && <CraftingPanel />}
        {tab === 'patrons' && <PatronsPanel dm={dm} onNotify={onNotify} />}
      </div>
    </div>
  );
}
