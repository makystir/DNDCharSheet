import { useEffect, useMemo, useRef, useState } from 'react';
import type { DmCombatant, DmCustomMonster, DmNote, DmPartyMember } from '../../types/dm';
import { combatantFromMember, customCombatant, makeCopies, parseCopyCount, MAX_COMBATANTS } from '../../logic/dm-encounter';
import { xpForCr } from '../../logic/dm-balance';
import { combatantFromNpc, libraryCombatants, libraryMonsters, notAddableMessage, type LibraryMonster } from '../../logic/dm-library';
import { filterNpcNotes } from '../../logic/dm-journal';
import { suggestStatBlockForNote } from '../../logic/npc-stat-blocks';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { recordRecentCreature } from '../../logic/dm-recent-creatures';
import { combatantFromSidekick } from '../../logic/dm-sidekick';
import { sidekickEligibility, sidekickLevelForParty } from '../../logic/sidekick';
import { usableCreatures } from '../../logic/dm-encounter';
import { SIDEKICK_CLASS_IDS, getSidekickClass, type SidekickClassId } from '../../data/sidekicks';
import { MonsterFilterBar, useMonsterFilter } from './MonsterFilterBar';
import styles from './dm.module.css';
import enc from './encounter.module.css';

type Tab = 'party' | 'npcs' | 'library' | 'sidekick' | 'custom';

interface LibraryEntry {
  key: string;
  name: string;
  detail: string;
  monster: LibraryMonster;
}

export interface AddCombatantsDialogProps {
  party: DmPartyMember[];
  /** The DM's own monsters, offered alongside the built-in creatures. */
  customMonsters: DmCustomMonster[];
  /** Party members already in this encounter. */
  presentMemberIds: string[];
  /** The campaign's saved NPC journal entries (generated NPCs). */
  npcs?: DmNote[];
  /** Journal note ids of NPCs already in this encounter. */
  presentNpcIds?: string[];
  /** keepOpen is true for the library's "Add and keep browsing" button: the caller should not close the dialog. */
  /**
   * Set when the campaign has the Sidekicks optional rule on: shows the Sidekick tab. The levels of the party members
   * with a known level give the default sidekick level (Tasha's 2020 (5e, 2014 rules) ch.4 "Starting Level").
   */
  sidekicks?: { partyLevels: number[] };
  onAdd: (combatants: DmCombatant[], keepOpen?: boolean) => void;
  onClose: () => void;
}

const newId = () => crypto.randomUUID();

const CUSTOM_DEFAULTS = {
  name: '',
  ac: '12',
  hpMax: '10',
  initiativeMod: '0',
  conSaveMod: '',
  cr: '',
  xp: '',
  resistances: '',
  vulnerabilities: '',
  immunities: '',
};

/** Rows are not virtualised, so only this many matches are drawn; narrow the filters to reach the rest. */
const MAX_SHOWN = 100;

function libraryEntries(customMonsters: DmCustomMonster[]): LibraryEntry[] {
  return libraryMonsters({ customMonsters })
    .filter((m) => m.addable)
    .map((m) => ({
      key: m.key,
      name: m.name,
      detail: `${m.source} · CR ${m.cr ?? '?'} · AC ${m.ac ?? '?'} · HP ${m.hpAverage ?? '?'}`,
      monster: m,
    }));
}

/** Adds party members, library creatures, or a custom creature to an encounter. */
export function AddCombatantsDialog({ party, customMonsters, presentMemberIds, npcs = [], presentNpcIds = [], sidekicks, onAdd, onClose }: AddCombatantsDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);
  useBodyScrollLock(true);
  const [tab, setTab] = useState<Tab>('party');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [qty, setQty] = useState('1');
  const [group, setGroup] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [custom, setCustom] = useState(CUSTOM_DEFAULTS);
  const [npcQuery, setNpcQuery] = useState('');
  const [npcId, setNpcId] = useState<string | null>(null);
  const [blockQuery, setBlockQuery] = useState('');
  // '' means no stat block; undefined means untouched, so the one saved with the NPC (or else the suggested one) is used.
  const [blockKey, setBlockKey] = useState<string | undefined>(undefined);
  const [npcManual, setNpcManual] = useState({ ac: '', hpMax: '', initiativeMod: '' });
  const [discarding, setDiscarding] = useState(false);
  const sidekickCreatures = useMemo(() => (sidekicks ? usableCreatures().filter((cr) => sidekickEligibility(cr).eligible) : []), [sidekicks]);
  const [skClass, setSkClass] = useState<SidekickClassId>('warrior');
  const [skCreatureId, setSkCreatureId] = useState('');
  const [skLevel, setSkLevel] = useState(() => String(sidekickLevelForParty(sidekicks?.partyLevels.length ? sidekicks.partyLevels : [1])));
  const [skHp, setSkHp] = useState('');
  const skCreature = sidekickCreatures.find((cr) => cr.id === skCreatureId);
  const skEligibility = skCreature ? sidekickEligibility(skCreature, skClass) : null;
  // Unsaved work: the Custom fields differ from their defaults.
  const dirty = JSON.stringify(custom) !== JSON.stringify(CUSTOM_DEFAULTS);
  // Overlay click and Escape ask first when there is unsaved work; Cancel is an explicit discard.
  const requestClose = () => (dirty ? setDiscarding(true) : onClose());
  useEffect(() => {
    if (discarding) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dirty) setDiscarding(true);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, dirty, discarding]);
  const entries = useMemo(() => libraryEntries(customMonsters), [customMonsters]);
  const filter = useMonsterFilter(useMemo(() => entries.map((e) => e.monster), [entries]));
  const matches = useMemo(() => {
    const keys = new Set(filter.matches.map((m) => m.key));
    return entries.filter((e) => keys.has(e.key));
  }, [entries, filter.matches]);
  const shown = matches.slice(0, MAX_SHOWN);

  const count = parseCopyCount(qty);
  const npcMatches = useMemo(() => filterNpcNotes(npcs, npcQuery), [npcs, npcQuery]);
  const pickedNpc = npcs.find((n) => n.id === npcId);
  const savedBlockKey = pickedNpc?.statBlockKey && entries.some((e) => e.key === pickedNpc.statBlockKey) ? pickedNpc.statBlockKey : '';
  // An NPC saved before stat blocks were generated gets the block its role suggests (DMG 2024 "Nonplayer Characters").
  const suggestedBlockKey = pickedNpc && !savedBlockKey ? suggestStatBlockForNote(pickedNpc).key : '';
  const effectiveBlockKey = blockKey ?? (savedBlockKey || (entries.some((e) => e.key === suggestedBlockKey) ? suggestedBlockKey : ''));
  const usingSuggestion = blockKey === undefined && !savedBlockKey && effectiveBlockKey !== '';
  const blockEntry = entries.find((e) => e.key === effectiveBlockKey);
  const blockOptions = useMemo(() => {
    const q = blockQuery.trim().toLowerCase();
    const list = entries.filter((e) => q === '' || e.name.toLowerCase().includes(q)).slice(0, MAX_SHOWN);
    return blockEntry && !list.some((e) => e.key === blockEntry.key) ? [blockEntry, ...list] : list;
  }, [entries, blockQuery, blockEntry]);

  const submit = (keepOpen = false) => {
    setError(null);
    setAdded(null);
    if (tab === 'party') {
      const made = party
        .filter((m) => picked.has(m.id))
        .flatMap((m) => {
          const c = combatantFromMember(m, newId());
          return c ? [c] : [];
        });
      if (made.length === 0) return setError('Pick at least one party member.');
      return onAdd(made);
    }
    if (tab === 'npcs') {
      if (!pickedNpc) return setError('Pick an NPC from the list.');
      let stats: LibraryMonster | { ac: number; hpMax: number; initiativeMod: number };
      if (blockEntry) stats = blockEntry.monster;
      else {
        const ac = Number(npcManual.ac);
        const hpMax = Number(npcManual.hpMax);
        const initiativeMod = Number(npcManual.initiativeMod);
        if (npcManual.ac.trim() === '' || !Number.isInteger(ac) || ac < 0 || ac > 40) return setError('Armor Class must be a whole number from 0 to 40.');
        if (npcManual.hpMax.trim() === '' || !Number.isInteger(hpMax) || hpMax < 1) return setError('Hit Points must be a whole number of 1 or more.');
        if (npcManual.initiativeMod.trim() === '' || !Number.isInteger(initiativeMod)) return setError('Initiative modifier must be a whole number.');
        stats = { ac, hpMax, initiativeMod };
      }
      const made = combatantFromNpc(pickedNpc, stats, newId());
      if (!made) return setError(notAddableMessage(blockEntry?.name ?? pickedNpc.title));
      if (blockEntry) recordRecentCreature(blockEntry.key);
      onAdd([made], keepOpen);
      if (keepOpen) setAdded(`Added ${pickedNpc.title}.`);
      return;
    }
    if (tab === 'library') {
      const entry = entries.find((e) => e.key === chosen);
      if (!entry) return setError('Pick a creature from the list.');
      const made = libraryCombatants(entry.monster, count, group, newId);
      if (!made) return setError(notAddableMessage(entry.name));
      recordRecentCreature(entry.key);
      onAdd(made, keepOpen);
      if (keepOpen) setAdded(`Added ${count > 1 ? `${count} x ` : ''}${entry.name}.`);
      return;
    }
    if (tab === 'sidekick') {
      if (!skCreature) return setError('Pick a creature for the sidekick.');
      const hp = Number(skHp);
      if (skHp.trim() === '' || !Number.isInteger(hp) || hp < 1) return setError("Type the sidekick's Hit Point maximum (a whole number of 1 or more).");
      const r = combatantFromSidekick({ creature: skCreature, classId: skClass, level: Number(skLevel), hpMax: hp }, newId());
      if (!r.ok) return setError(r.error);
      return onAdd([r.combatant]);
    }
    if (custom.name.trim() === '') return setError('Give the creature a name.');
    const base = customCombatant(newId(), {
      name: custom.name,
      ac: Number(custom.ac),
      hpMax: Number(custom.hpMax),
      initiativeMod: Number(custom.initiativeMod),
      conSaveMod: custom.conSaveMod.trim() === '' ? undefined : Number(custom.conSaveMod),
      cr: custom.cr,
      xp: custom.xp.trim() === '' ? (xpForCr(custom.cr.trim()) ?? undefined) : Number(custom.xp),
      resistances: custom.resistances,
      vulnerabilities: custom.vulnerabilities,
      immunities: custom.immunities,
    });
    return onAdd(makeCopies(base, count, newId, group));
  };

  const setC = (key: keyof typeof custom, value: string) => setCustom((c) => ({ ...c, [key]: value }));
  const togglePicked = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const copiesControls = (
    <div className={styles.row}>
      <label className={styles.field} style={{ flex: '0 1 120px' }}>
        <span className={styles.fieldLabel}>How many</span>
        <input className={styles.input} type="number" min={1} max={MAX_COMBATANTS} value={qty} onChange={(e) => setQty(e.target.value)} />
      </label>
      {count > 1 && (
        <label className={styles.row}>
          <input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} />
          <span>Roll Initiative once for the group</span>
        </label>
      )}
    </div>
  );

  const panelProps = (id: string) => ({ role: 'tabpanel', id: panelIdFor('dm-addcombatants', id), 'aria-labelledby': tabIdFor('dm-addcombatants', id) });

  return (
    <>
      <div className={styles.overlay} onClick={requestClose} role="dialog" aria-modal="true" aria-label="Add combatants">
        <div ref={ref} className={styles.dialog} onClick={(e) => e.stopPropagation()}>
          <h2 className={styles.dialogTitle}>Add combatants</h2>
          <AccessibleTabs
            ariaLabel="What to add"
            idBase="dm-addcombatants"
            groups={[
              {
                tabs: [
                  { id: 'party', label: 'Party' },
                  { id: 'npcs', label: 'NPCs' },
                  { id: 'library', label: 'Creature library' },
                  ...(sidekicks ? [{ id: 'sidekick' as const, label: 'Sidekick' }] : []),
                  { id: 'custom', label: 'Custom' },
                ],
              },
            ]}
            value={tab}
            onChange={(id) => {
              setTab(id);
              setError(null);
            }}
            className={styles.tabs}
            tabClassName={styles.tab}
            activeTabClassName={styles.tabActive}
          />
          {tab === 'party' && (
            <div className={styles.stack} {...panelProps('party')}>
              {party.length === 0 ? (
                <p className={styles.muted}>This campaign has no party members yet. Add them on the Party page.</p>
              ) : (
                <>
                  <div className={styles.row}>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => setPicked(new Set(party.filter((m) => !presentMemberIds.includes(m.id)).map((m) => m.id)))}
                    >
                      Select everyone
                    </button>
                    <button type="button" className={styles.btn} onClick={() => setPicked(new Set())}>
                      Clear
                    </button>
                  </div>
                  <ul className={enc.pickList}>
                    {party.map((m) => {
                      const present = presentMemberIds.includes(m.id);
                      return (
                        <li key={m.id}>
                          <label className={enc.pickItem}>
                            <input
                              type="checkbox"
                              checked={picked.has(m.id)}
                              disabled={present}
                              onChange={() => togglePicked(m.id)}
                            />
                            <span>
                              {m.name}
                              {present && <span className={styles.muted}> (already in this encounter)</span>}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          )}

          {tab === 'npcs' && (
            <div className={styles.stack} {...panelProps('npcs')}>
              {npcs.length === 0 ? (
                <p className={styles.muted}>
                  This campaign has no saved NPCs. Generate one on the Generators page and save it to the journal.
                </p>
              ) : (
                <>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Search NPCs</span>
                    <input
                      className={styles.input}
                      type="search"
                      value={npcQuery}
                      placeholder="Name, species or role"
                      onChange={(e) => setNpcQuery(e.target.value)}
                    />
                  </label>
                  <ul className={enc.pickList} aria-label="NPCs">
                    {npcMatches.length === 0 && <li className={styles.muted}>No NPC matches that search.</li>}
                    {npcMatches.slice(0, MAX_SHOWN).map((n) => (
                      <li key={n.id}>
                        <label className={enc.pickItem}>
                          <input
                            type="radio"
                            name="npc-note"
                            checked={npcId === n.id}
                            onChange={() => {
                              setNpcId(n.id);
                              setBlockKey(undefined);
                              setBlockQuery('');
                            }}
                          />
                          <span>
                            {n.title}
                            {presentNpcIds.includes(n.id) && <span className={styles.muted}> (already in this encounter)</span>}
                            <span className={styles.muted}> · {n.body.split('\n').find((l) => l.trim() !== '') ?? ''}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {npcMatches.length > MAX_SHOWN && (
                    <p className={styles.muted}>
                      Showing the first {MAX_SHOWN} of {npcMatches.length} matches. Narrow the search to see the rest.
                    </p>
                  )}
                  {pickedNpc && (
                    <div className={styles.stack}>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Find a stat block</span>
                        <input className={styles.input} type="search" value={blockQuery} onChange={(e) => setBlockQuery(e.target.value)} />
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Stat block</span>
                        <select className={styles.input} value={effectiveBlockKey} onChange={(e) => setBlockKey(e.target.value)}>
                          <option value="">No stat block (enter AC and HP)</option>
                          {blockOptions.map((e) => (
                            <option key={e.key} value={e.key}>
                              {e.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {blockEntry ? (
                        <p className={styles.muted}>
                          {blockEntry.detail}
                          {usingSuggestion && ' (suggested from the role, not saved on the note)'}
                        </p>
                      ) : (
                        <>
                          <p className={styles.muted}>
                            DM-entered stats: these numbers are yours, not from a book. With no stat block the NPC has no XP value and is not counted in the encounter XP.
                          </p>
                          <div className={styles.formGrid}>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>Armor Class (DM-entered)</span>
                              <input className={styles.input} type="number" value={npcManual.ac} onChange={(e) => setNpcManual((m) => ({ ...m, ac: e.target.value }))} />
                            </label>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>Hit Points (DM-entered)</span>
                              <input className={styles.input} type="number" value={npcManual.hpMax} onChange={(e) => setNpcManual((m) => ({ ...m, hpMax: e.target.value }))} />
                            </label>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>Initiative modifier (DM-entered)</span>
                              <input className={styles.input} type="number" value={npcManual.initiativeMod} onChange={(e) => setNpcManual((m) => ({ ...m, initiativeMod: e.target.value }))} />
                            </label>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {added && (
                    <p className={styles.muted} role="status">
                      {added}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {tab === 'library' && (
            <div className={styles.stack} {...panelProps('library')}>
              <div className={styles.row}>
                <MonsterFilterBar filter={filter} searchLabel="Search creatures" />
              </div>
              <ul className={enc.pickList} aria-label="Creatures">
                {shown.length === 0 && <li className={styles.muted}>No creature matches those filters.</li>}
                {shown.map((e) => (
                  <li key={e.key}>
                    <label className={enc.pickItem}>
                      <input type="radio" name="library-creature" checked={chosen === e.key} onChange={() => setChosen(e.key)} />
                      <span>
                        {e.name}
                        <span className={styles.muted}> · {e.detail}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {matches.length > shown.length && (
                <p className={styles.muted}>
                  Showing the first {shown.length} of {matches.length} matches. Narrow the search or filters to see the rest.
                </p>
              )}
              {copiesControls}
              {added && (
                <p className={styles.muted} role="status">
                  {added}
                </p>
              )}
            </div>
          )}

          {tab === 'sidekick' && sidekicks && (
            <div className={styles.stack} {...panelProps('sidekick')}>
              <p className={styles.muted}>
                A creature of Challenge Rating 1/2 or lower with levels in a sidekick class. It starts at the party's average level, makes
                Death Saving Throws at 0 Hit Points and counts as a character, so it has no XP value. Type its Hit Point maximum: the
                printed Hit Points plus a rolled Hit Die and its Constitution modifier (at least 1) for each level it gained. The card's
                notes list the attack and DC changes for its proficiency bonus and its class features.
              </p>
              <div className={styles.formGrid}>
                <label className={`${styles.field} ${styles.fieldSm}`}>
                  <span className={styles.fieldLabel}>Sidekick class</span>
                  <select className={styles.input} value={skClass} onChange={(e) => setSkClass(e.target.value as SidekickClassId)}>
                    {SIDEKICK_CLASS_IDS.map((id) => (
                      <option key={id} value={id}>
                        {getSidekickClass(id).name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={`${styles.field} ${styles.fieldLg}`}>
                  <span className={styles.fieldLabel}>Creature</span>
                  <select className={styles.input} value={skCreatureId} onChange={(e) => setSkCreatureId(e.target.value)}>
                    <option value="">Choose a creature</option>
                    {sidekickCreatures.map((cr) => (
                      <option key={cr.id} value={cr.id}>
                        {cr.name} (CR {cr.challenge.cr ?? '?'})
                      </option>
                    ))}
                  </select>
                </label>
                <label className={`${styles.field} ${styles.fieldXs}`}>
                  <span className={styles.fieldLabel}>Level</span>
                  <input className={styles.input} type="number" min={1} max={20} value={skLevel} onChange={(e) => setSkLevel(e.target.value)} />
                </label>
                <label className={`${styles.field} ${styles.fieldSm}`}>
                  <span className={styles.fieldLabel}>Hit Point maximum</span>
                  <input className={styles.input} type="number" min={1} value={skHp} onChange={(e) => setSkHp(e.target.value)} />
                </label>
              </div>
              {skCreature && 'average' in skCreature.hp && (
                <span className={styles.muted}>
                  {skCreature.name}: AC {String(skCreature.ac)}, printed Hit Points {skCreature.hp.average ?? '?'}
                  {skCreature.hp.dice ? ` (${skCreature.hp.dice})` : ''}.
                </span>
              )}
              {skEligibility && !skEligibility.eligible && <p className={styles.error}>{skEligibility.reasons.join(' ')}</p>}
            </div>
          )}

          {tab === 'custom' && (
            <div className={styles.stack} {...panelProps('custom')}>
              <div className={styles.formGrid}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Name</span>
                  <input className={styles.input} value={custom.name} onChange={(e) => setC('name', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Armor Class</span>
                  <input className={styles.input} type="number" value={custom.ac} onChange={(e) => setC('ac', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Hit Points</span>
                  <input className={styles.input} type="number" value={custom.hpMax} onChange={(e) => setC('hpMax', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Initiative modifier</span>
                  <input className={styles.input} type="number" value={custom.initiativeMod} onChange={(e) => setC('initiativeMod', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Constitution save modifier (optional)</span>
                  <input className={styles.input} type="number" value={custom.conSaveMod} onChange={(e) => setC('conSaveMod', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Challenge Rating (optional)</span>
                  <input className={styles.input} value={custom.cr} onChange={(e) => setC('cr', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>XP value (optional; filled in from the CR if left empty)</span>
                  <input className={styles.input} type="number" value={custom.xp} onChange={(e) => setC('xp', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Resistances (for example Fire; Cold)</span>
                  <input className={styles.input} value={custom.resistances} onChange={(e) => setC('resistances', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Vulnerabilities</span>
                  <input className={styles.input} value={custom.vulnerabilities} onChange={(e) => setC('vulnerabilities', e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Immunities</span>
                  <input className={styles.input} value={custom.immunities} onChange={(e) => setC('immunities', e.target.value)} />
                </label>
              </div>
              {copiesControls}
            </div>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.dialogActions}>
            <button type="button" className={styles.btn} onClick={onClose}>
              Cancel
            </button>
            {(tab === 'library' || tab === 'npcs') && (
              <button type="button" className={styles.btn} onClick={() => submit(true)}>
                Add and keep browsing
              </button>
            )}
            <button type="button" className={styles.btnPrimary} onClick={() => submit()}>
              Add to encounter
            </button>
          </div>
        </div>
      </div>
      {discarding && (
        <ConfirmDialog
          title="Discard changes"
          message="Discard what you have entered?"
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onCancel={() => setDiscarding(false)}
          onConfirm={onClose}
        />
      )}
    </>
  );
}
