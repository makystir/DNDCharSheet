import { useState } from 'react';
import { Dices } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useDmCommand } from '../../hooks/useDmCommand';
import type { DmCommandRequest } from '../../logic/dm-actions';
import { ALIGNMENTS, type Alignment } from '../../types/character';
import { CLASS_LIST, type ClassId } from '../../data/classes';
import { getSpecies, type SpeciesId } from '../../data/species';
import { SHOP_TYPES } from '../../data/dm-flavor-tables';
import { THEMES, type MenuLocale, type MenuTier } from '../../data/shop-menu-kinds';
import type { ShopId } from '../../data/shop-catalog';
import type { NameGender } from '../../data/name-tables';
import type { DmApi, OpenJournal } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { noteById } from '../../logic/dm-journal';
import {
  NPC_PARTS,
  dmgShopName,
  firstName,
  generateDmgTavernName,
  generateNpc,
  generateShopName,
  generateTavernName,
  npcHeadline,
  npcJournalBody,
  npcSpecies,
  rollDmgShopType,
  rerollNpcPart,
  saveNpcToJournal,
  savePlaceWithOwner,
  shopTypeById,
  type GeneratedNpc,
  type NpcPart,
} from '../../logic/dm-generators';
import {
  generateShopMenu,
  kindForDmgType,
  menuSourceFor,
  menuText,
  noMenu,
  replaceMenuItem,
  resolveShopChoices,
  type ShopMenu,
} from '../../logic/dm-shop-menu';
import { clockNow } from '../../logic/dm-mode';
import { createDefaultRng } from '../../logic/random';
import { suggestStatBlock, templateById } from '../../logic/npc-stat-blocks';
import { Card } from '../shared/Card';
import { AccessibleTabs } from '../shared/AccessibleTabs';
import { panelIdFor, tabIdFor } from '../shared/tabIds';
import { NpcStatBlockRow } from './NpcStatBlockRow';
import { DmgGenerator, type DmgResult } from './DmgGenerator';
import { menuFromShopMenu } from '../../logic/dm-menu';
import { ShopMenuView } from './ShopMenuView';
import { AddToEncounterButton, AddToSessionNoteButton, type PreparedNpcNote } from './GeneratorActions';
import type { DmData } from '../../types/dm';
import type { DmgGeneratorId } from '../../logic/dmg-generators';
import { SectionHeader } from '../shared/SectionHeader';
import { CustomTablesCard } from './CustomTablesCard';
import { pushPrevious, swapPrevious } from '../../logic/dm-result-history';
import styles from './dm.module.css';
import gen from './generators.module.css';

interface GeneratorsPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenCampaign: () => void;
  onOpenJournal: OpenJournal;
  /** Opens the Library page on a stat block (a Library key such as npc:guard). */
  onOpenLibrary?: (key: string) => void;
  /** Opens the Prices page searching for an item (a shop menu item's name). */
  onOpenPrices?: (itemName: string) => void;
  /** A palette command for this page (roll a quick NPC). */
  command?: DmCommandRequest | null;
  onCommandHandled?: () => void;
  /** A custom table to open selected (handed over by a palette search result). */
  initialTableId?: string;
  /** Changes each time a search result opens a table, so the same table can be opened again. */
  tableOpenKey?: number;
}

/** A generated NPC, and the journal note it was saved as (cleared when the NPC changes). */
interface NpcResult {
  npc: GeneratedNpc;
  savedId?: string;
  /** The DM's stat block pick: a template id, '' for none, or absent to follow the suggestion. */
  statBlock?: string;
}

interface PlaceResult {
  place: { name: string; owner: GeneratedNpc; dmgType?: string };
  /** The DM's stat block pick for the owner (as NpcResult.statBlock). Cleared with a new owner. */
  ownerStatBlock?: string;
  /** The place's journal note (the owner's note is linked from it). */
  savedId?: string;
  /** The owner's journal note, saved with the place. Meaningful only while savedId is set. */
  ownerId?: string;
  /** The options in force when it was rolled, restored into the selects after a tab switch. */
  source: 'original' | 'dmg';
  /** The Kind of shop select value, which may be 'random'. */
  trade: string;
  /** The resolved kind: a SHOP_TYPES id, 'tavern', or '' for a DMG type with no catalog shop. */
  kindId: string;
  menu: ShopMenu;
  /** The Locale, Price tier and Theme select values in force, restored after a tab switch. */
  choice: MenuChoice;
}

interface MenuChoice {
  locale: MenuLocale | 'random';
  tier: MenuTier | 'random';
  theme: ShopId | '';
}

type ResultProps<T> = { result: T | null; onResult: (r: T | null) => void; /** Called just before a new roll replaces the shown result, so the page can keep it as a previous result. */ onRolling?: () => void };

type Tab = 'npc' | 'tavern' | 'shop' | DmgGeneratorId;

const TABS: { id: Tab; label: string }[] = [
  { id: 'npc', label: 'Quick NPC' },
  { id: 'tavern', label: 'Tavern' },
  { id: 'shop', label: 'Shop' },
  { id: 'settlement', label: 'Settlement' },
  { id: 'adventure', label: 'Adventure seed' },
  { id: 'dungeon', label: 'Dungeon' },
  { id: 'npcDetails', label: 'NPC details' },
  { id: 'weather', label: 'Weather' },
  { id: 'monster', label: 'Monster behavior' },
];

/** The tabs in two groups, so the rows keep their layout as the width changes. */
const TAB_GROUPS: { label: string; tabs: Tab[] }[] = [
  { label: 'Who they meet', tabs: ['npc', 'npcDetails'] },
  { label: 'Where they go', tabs: ['tavern', 'shop', 'settlement', 'dungeon'] },
  { label: 'What happens', tabs: ['adventure', 'weather', 'monster'] },
];
type AnyResult = NpcResult | PlaceResult | DmgResult;
/** A short name for a replaced result, shown on its Previous results button. */
function previousLabel(tab: Tab, r: AnyResult): string {
  if (tab === 'npc') return (r as NpcResult).npc.name;
  if (tab === 'tavern' || tab === 'shop') return (r as PlaceResult).place.name;
  const first = (r as DmgResult).parts[0];
  const text = first ? `${first.label}: ${first.text}` : 'Result';
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}
/** Buttons that bring back the last results this tab replaced. The shown result takes the place of the one picked. */
function PreviousResults({ items, onShow }: { items: string[]; onShow: (index: number) => void }) {
  if (items.length === 0) return null;
  return (
    <div className={styles.stack} style={{ marginTop: 16 }} role="group" aria-label="Previous results">
      <span className={styles.fieldLabel}>Previous results</span>
      <span className={styles.muted}>Kept for this visit only, not saved to the campaign. Showing one swaps it with the result on screen.</span>
      <div className={styles.row}>
        {items.map((label, i) => (
          <button key={i} type="button" className={styles.btn} onClick={() => onShow(i)} aria-label={`Show previous result ${i + 1}: ${label}`}>
            {i + 1}. {label}
          </button>
        ))}
      </div>
    </div>
  );
}
const tabLabel = (id: Tab) => TABS.find((t) => t.id === id)?.label ?? id;
const GENDER_OPTIONS: { value: NameGender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'neutral', label: 'Nonbinary' },
];

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The NPC as read on screen: one block per part, each with its own "Roll again". */
function NpcCard({ npc, onReroll, footer }: { npc: GeneratedNpc; onReroll: (part: NpcPart) => void; footer?: React.ReactNode }) {
  const a = npc.appearance;
  const row = (part: NpcPart, content: React.ReactNode) => {
    const label = NPC_PARTS.find((p) => p.part === part)?.label ?? part;
    return (
      <div className={gen.part}>
        <div className={gen.partBody}>{content}</div>
        <button type="button" className={styles.btn} onClick={() => onReroll(part)} aria-label={`Roll the ${label} again`}>
          <Dices size={16} aria-hidden="true" /> Again
        </button>
      </div>
    );
  };
  return (
    <div className={gen.npc} aria-label="Generated NPC">
      <h3 className={gen.headline}>{npcHeadline(npc)}</h3>
      {row(
        'name',
        <span className={styles.muted}>
          {npc.speciesName}
          {npc.lineage ? ` (${npc.lineage})` : ''}, {npc.gender === 'neutral' ? 'nonbinary' : npc.gender}. {npc.alignment}.
        </span>,
      )}
      {row(
        'look',
        <span>
          Age {npc.age}. Height {a.height}, weight {a.weight}. {a.eyes} eyes, {a.hair.toLowerCase()} hair, {a.skin.toLowerCase()} skin.
        </span>,
      )}
      {row('description', <span>{npc.description}</span>)}
      {row('ideal', <span><strong>Ideal.</strong> {npc.ideal}</span>)}
      {row('flaw', <span><strong>Flaw.</strong> {npc.flaw}</span>)}
      {row(
        'goals',
        <span>
          <strong>Short-term goal.</strong> {npc.shortTermGoal}
          <br />
          <strong>Long-term goal.</strong> {npc.longTermGoal}
        </span>,
      )}
      {footer}
    </div>
  );
}

/**
 * The stat block for a generated NPC: the app's suggestion unless the DM picked another block
 * (`override`, '' meaning none). `ref` is what the saved note names; it is absent for "No stat block".
 */
function statBlockChoice(npc: GeneratedNpc, override: string | undefined) {
  const suggestion = suggestStatBlock(npc);
  const templateId = override ?? suggestion.templateId;
  const template = templateById(templateId);
  const ref = template
    ? { name: template.name, source: `Monster Manual 2024, p.${template.page}`, key: `npc:${template.id}`, defaultPick: suggestion.basis === 'default' && suggestion.templateId === template.id }
    : undefined;
  return { suggestion, templateId: template ? templateId : '', ref };
}
/** Quick NPC: pick what you know, leave the rest random, roll parts again, save to the journal. */
function NpcGenerator({
  dm,
  onNotify,
  onOpenJournal,
  onOpenLibrary,
  result: current,
  onResult,
  onRolling,
  rollRequest,
  onRollHandled,
}: Omit<GeneratorsPageProps, 'onOpenCampaign'> & ResultProps<NpcResult> & { rollRequest?: DmCommandRequest | null; onRollHandled?: () => void }) {
  const campaign = activeCampaign(dm.data);
  const [species, setSpecies] = useState<SpeciesId | ''>('');
  const [gender, setGender] = useState<NameGender | ''>('');
  const [alignment, setAlignment] = useState<Alignment | ''>('');
  const [classId, setClassId] = useState<ClassId | ''>('');
  const [role, setRole] = useState('');
  const npc = current?.npc ?? null;
  // A new NPC follows the suggestion again; rolling one part again keeps the DM's pick.
  const choice = npc ? statBlockChoice(npc, current?.statBlock) : null;
  const roll = () => {
    onRolling?.();
    onResult({
      npc: generateNpc(createDefaultRng(), {
        species: species || undefined,
        gender: gender || undefined,
        alignment: alignment || undefined,
        classId: classId || undefined,
        role,
      }),
    });
  };

  // The palette's "Roll a quick NPC": rolls with the options as they stand.
  useDmCommand(rollRequest, onRollHandled, () => roll());

  /** The NPC's journal note, saved now unless it already is. Nothing is stored until the add to the encounter succeeds. */
  const prepareNote = (data: DmData, now: number): PreparedNpcNote => {
    const existing = current?.savedId && campaign ? noteById(campaign.journal, current.savedId) : undefined;
    if (existing) return { data, note: existing, savedNow: false, onSaved: () => {} };
    const id = crypto.randomUUID();
    const saved = saveNpcToJournal(data, campaign?.id ?? '', npc as GeneratedNpc, { npc: id }, now, choice?.ref);
    return { data: saved.data, note: { id, title: saved.title }, savedNow: true, onSaved: () => onResult({ npc: npc as GeneratedNpc, savedId: id, statBlock: current?.statBlock }) };
  };

  const save = () => {
    if (!npc || !campaign || !choice) return;
    const now = clockNow();
    const noteId = crypto.randomUUID();
    const result = saveNpcToJournal(dm.data, campaign.id, npc, { npc: noteId }, now, choice.ref);
    dm.replace(result.data);
    onResult({ npc, savedId: noteId, statBlock: current?.statBlock });
    onNotify(`${result.title} saved to the journal of ${campaign.name}.`);
  };

  return (
    <div className={styles.stack}>
      <div className={`${styles.formGrid} ${gen.filterGrid}`}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Species</span>
          <select className={styles.input} value={species} onChange={(e) => setSpecies(e.target.value as SpeciesId | '')}>
            <option value="">Any</option>
            {npcSpecies().map((id) => (
              <option key={id} value={id}>
                {getSpecies(id)?.name ?? id}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Gender</span>
          <select className={styles.input} value={gender} onChange={(e) => setGender(e.target.value as NameGender | '')}>
            <option value="">Any</option>
            {GENDER_OPTIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Alignment</span>
          <select className={styles.input} value={alignment} onChange={(e) => setAlignment(e.target.value as Alignment | '')}>
            <option value="">Any</option>
            {ALIGNMENTS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Class flavor</span>
          <select className={styles.input} value={classId} onChange={(e) => setClassId(e.target.value as ClassId | '')}>
            <option value="">None</option>
            {CLASS_LIST.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Role, in your words (optional)</span>
          <input
            className={styles.input}
            value={role}
            maxLength={60}
            onChange={(e) => setRole(e.target.value)}
            placeholder="For example: blacksmith"
          />
        </label>
      </div>
      <div className={styles.row}>
        <button type="button" className={styles.btnPrimary} onClick={roll}>
          Generate NPC
        </button>
        {npc && (
          <>
            <button type="button" className={styles.btn} onClick={save} disabled={!campaign || !!current?.savedId}>
              {current?.savedId ? 'Saved' : 'Save to journal'}
            </button>
            <AddToEncounterButton
              dm={dm}
              onNotify={onNotify}
              npcName={npc.name}
              statBlockKey={choice?.ref?.key}
              prepare={prepareNote}
            />
            <AddToSessionNoteButton dm={dm} onNotify={onNotify} text={`${npcHeadline(npc)}\n${npcJournalBody(npc)}`} />
            <button
              type="button"
              className={styles.btn}
              onClick={async () => onNotify((await copyText(`${npcHeadline(npc)}\n${npcJournalBody(npc)}`)) ? 'Copied.' : 'Could not copy. Select the text instead.')}
            >
              Copy text
            </button>
            {campaign && (
              <button type="button" className={styles.btn} onClick={() => onOpenJournal(current?.savedId)}>
                Open journal
              </button>
            )}
          </>
        )}
        {npc && !campaign && <span className={styles.muted}>Create a campaign to save NPCs to its journal.</span>}
      </div>
      {npc && choice && (
        <NpcCard
          npc={npc}
          onReroll={(part) => onResult({ npc: rerollNpcPart(createDefaultRng(), npc, part), statBlock: current?.statBlock })}
          footer={
            // A different stat block is a change to the NPC, so it clears savedId like the other edits.
            <NpcStatBlockRow suggestion={choice.suggestion} value={choice.templateId} onChange={(id) => onResult({ npc, statBlock: id })} onOpenLibrary={onOpenLibrary} />
          }
        />
      )}
      <p className={styles.muted}>
        Names, looks and the description come from the same generators as the character wizard. Class flavor (how they carry themselves) only changes how the description reads. It gives the NPC no class features, and the species is not a stat block.
      </p>
    </div>
  );
}

/** A tavern or a shop: a name and an owner, saved to the journal as two linked entries, with a priced menu. */
function PlaceGenerator({ kind, dm, onNotify, onOpenJournal, onOpenLibrary, onOpenPrices, result: current, onResult, onRolling }: { kind: 'tavern' | 'shop' } & Omit<GeneratorsPageProps, 'onOpenCampaign'> & ResultProps<PlaceResult>) {
  const campaign = activeCampaign(dm.data);
  const [trade, setTrade] = useState(current?.trade ?? SHOP_TYPES[0].id);
  // 'original' uses this app's word lists; 'dmg' uses the DMG 2024 p.94 tables.
  const [source, setSource] = useState<'original' | 'dmg'>(current?.source ?? 'original');
  const [locale, setLocale] = useState<MenuChoice['locale']>(current?.choice.locale ?? 'urban');
  const [tier, setTier] = useState<MenuChoice['tier']>(current?.choice.tier ?? 'normal');
  const [theme, setTheme] = useState<MenuChoice['theme']>(current?.choice.theme ?? '');
  const place = current?.place ?? null;
  const dmg = source === 'dmg';
  const choice: MenuChoice = { locale, tier, theme };
  const withOpts = (r: Pick<PlaceResult, 'place' | 'kindId' | 'menu' | 'ownerStatBlock'>): PlaceResult => ({ ...r, source, trade, choice });
  const ownerChoice = place ? statBlockChoice(place.owner, current?.ownerStatBlock) : null;
  const showTheme = kind === 'shop' && !dmg && (trade === 'random' || !!menuSourceFor(trade)?.themeable);

  const rollOwner = (role: string) => generateNpc(createDefaultRng(), { role: role.toLowerCase() });
  const ownerRole = (tradeLabel: string) => (kind === 'tavern' ? 'innkeeper' : tradeLabel);
  /** The trade as read on screen: the DMG type text, or the label of the resolved kind. */
  const tradeLabel = (dmgType: string | undefined, kindId: string) => dmgType ?? shopTypeById(kindId).label;

  /** Names a place for an owner. A DMG shop name is built from the rolled DMG shop type. */
  const build = (owner: GeneratedNpc, dmgType: string | undefined, kindId: string) => {
    const rng = createDefaultRng();
    if (kind === 'tavern') return { owner, name: dmg ? generateDmgTavernName(rng) : generateTavernName(rng) };
    if (dmg) return { owner, dmgType, name: dmgShopName(dmgType ?? '', firstName(owner.name)) };
    return { owner, name: generateShopName(rng, kindId, firstName(owner.name)) };
  };

  /** Rolls Random choices and builds the menu. A DMG type with no catalog shop gets no menu and no draws. */
  const rollMenu = (dmgType: string | undefined): { kindId: string; menu: ShopMenu } => {
    const rng = createDefaultRng();
    if (kind === 'shop' && dmg) {
      const mapped = kindForDmgType(dmgType ?? '');
      if (!mapped) return { kindId: '', menu: noMenu('') };
      const { kindId, options } = resolveShopChoices(rng, mapped.kind, choice);
      return { kindId, menu: generateShopMenu(rng, kindId, options, { nearest: mapped.nearest }) };
    }
    const { kindId, options } = resolveShopChoices(rng, kind === 'tavern' ? 'tavern' : trade, choice);
    return { kindId, menu: generateShopMenu(rng, kindId, options) };
  };

  const roll = () => {
    onRolling?.();
    const dmgType = kind === 'shop' && dmg ? rollDmgShopType(createDefaultRng()) : undefined;
    const { kindId, menu } = rollMenu(dmgType);
    onResult(withOpts({ place: build(rollOwner(ownerRole(tradeLabel(dmgType, kindId))), dmgType, kindId), kindId, menu }));
  };

  const newName = () => {
    if (!place || !current) return;
    if (kind === 'shop' && dmg) {
      // A new DMG type is a new kind of shop, so the menu is rebuilt for it.
      const dmgType = rollDmgShopType(createDefaultRng());
      const { kindId, menu } = rollMenu(dmgType);
      onResult(withOpts({ place: build(place.owner, dmgType, kindId), kindId, menu, ownerStatBlock: current.ownerStatBlock }));
      return;
    }
    onResult(withOpts({ place: build(place.owner, undefined, current.kindId), kindId: current.kindId, menu: current.menu, ownerStatBlock: current.ownerStatBlock }));
  };

  const newOwner = () => {
    if (!place || !current) return;
    const owner = rollOwner(ownerRole(tradeLabel(place.dmgType, current.kindId)));
    onResult(
      withOpts({
        place: kind === 'tavern' ? { ...place, owner } : build(owner, place.dmgType, current.kindId),
        kindId: current.kindId,
        menu: current.menu,
      }),
    );
  };

  /** Any change to the menu clears savedId, like the other edits on this page. */
  const setMenu = (menu: ShopMenu) => {
    if (!current) return;
    onResult({ ...current, menu, choice, savedId: undefined });
  };

  const newMenu = () => {
    if (!current) return;
    const rng = createDefaultRng();
    const { options } = resolveShopChoices(rng, current.kindId, choice);
    const nearest = kind === 'shop' && current.place.dmgType ? kindForDmgType(current.place.dmgType)?.nearest : undefined;
    setMenu(generateShopMenu(rng, current.kindId, options, { nearest }));
  };

  const copyMenu = async () => {
    if (!place || !current) return;
    onNotify((await copyText(menuText(current.menu, place.name))) ? 'Copied.' : 'Could not copy. Select the text instead.');
  };

  const placeSaveInput = (cur: PlaceResult, p: NonNullable<typeof place>) => ({
    kind,
    name: p.name,
    trade: kind === 'shop' ? tradeLabel(p.dmgType, cur.kindId) : undefined,
    // The menu is attached to the place note as a structured menu, shown there like this page's menu.
    menu: menuFromShopMenu(cur.menu),
  });

  /** The owner's journal note (saved with the place unless it already is), for adding the owner to an encounter. */
  const prepareOwner = (data: DmData, now: number): PreparedNpcNote => {
    if (!place || !current || !campaign) throw new Error('No place to save');
    const existing = current.savedId && current.ownerId ? noteById(campaign.journal, current.ownerId) : undefined;
    if (existing) return { data, note: existing, savedNow: false, onSaved: () => {} };
    const placeId = crypto.randomUUID();
    const ownerId = crypto.randomUUID();
    const saved = savePlaceWithOwner(data, campaign.id, placeSaveInput(current, place), place.owner, { place: placeId, owner: ownerId }, now, ownerChoice?.ref);
    return { data: saved.data, note: { id: ownerId, title: saved.ownerTitle }, savedNow: true, onSaved: () => onResult({ ...current, savedId: placeId, ownerId }) };
  };

  /** What "Add to session note" appends: the place, its owner and the menu, as "Copy menu" would give it. */
  const sessionText = () => {
    if (!place || !current) return '';
    const what = kind === 'tavern' ? 'A tavern' : `A ${tradeLabel(place.dmgType, current.kindId).toLowerCase()}`;
    return [`${place.name}. ${what}, owned by ${npcHeadline(place.owner)}.`, current.menu.entries.length > 0 ? menuText(current.menu, place.name) : ''].filter(Boolean).join('\n');
  };

  const save = () => {
    if (!place || !campaign || !current) return;
    const now = clockNow();
    const placeId = crypto.randomUUID();
    const ownerId = crypto.randomUUID();
    const result = savePlaceWithOwner(
      dm.data,
      campaign.id,
      placeSaveInput(current, place),
      place.owner,
      { place: placeId, owner: ownerId },
      now,
      ownerChoice?.ref,
    );
    dm.replace(result.data);
    onResult({ ...current, savedId: placeId, ownerId, source: current.source, trade: current.trade });
    onNotify(`${result.placeTitle} and its owner ${result.ownerTitle} saved to the journal.`);
  };

  const hasMenu = !!current && current.menu.empty !== 'no-catalog-shop';
  return (
    <div className={styles.stack}>
      <div className={`${styles.formGrid} ${gen.filterGrid}`}>
        {kind === 'shop' && !dmg && (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Kind of shop</span>
            <select className={styles.input} value={trade} onChange={(e) => setTrade(e.target.value)}>
              <option value="random">Random</option>
              {SHOP_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Locale</span>
          <select className={styles.input} value={locale} onChange={(e) => setLocale(e.target.value as MenuChoice['locale'])}>
            <option value="rural">Rural</option>
            <option value="urban">Urban</option>
            <option value="premium">Premium</option>
            <option value="random">Random</option>
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Price tier</span>
          <select className={styles.input} value={tier} onChange={(e) => setTier(e.target.value as MenuChoice['tier'])}>
            <option value="cheap">Cheap</option>
            <option value="normal">Normal</option>
            <option value="expensive">Expensive</option>
            <option value="random">Random</option>
          </select>
        </label>
        {showTheme && (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Theme</span>
            <select className={styles.input} value={theme} onChange={(e) => setTheme(e.target.value as MenuChoice['theme'])}>
              <option value="">None</option>
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Name source</span>
          <select className={styles.input} value={source} onChange={(e) => setSource(e.target.value as 'original' | 'dmg')}>
            <option value="original">Original word lists</option>
            <option value="dmg">{kind === 'tavern' ? 'DMG Tavern Names table (p.94)' : 'DMG Random Shops table (p.94)'}</option>
          </select>
        </label>
      </div>
      <div className={styles.row}>
        <button type="button" className={styles.btnPrimary} onClick={roll}>
          {kind === 'tavern' ? 'Generate tavern' : 'Generate shop'}
        </button>
        {place && current && (
          <>
            <button type="button" className={styles.btn} onClick={newName}>
              New name
            </button>
            <button type="button" className={styles.btn} onClick={newOwner}>
              New owner
            </button>
            {hasMenu && (
              <button type="button" className={styles.btn} onClick={newMenu}>
                New menu
              </button>
            )}
            {current.menu.entries.length > 0 && (
              <button type="button" className={styles.btn} onClick={copyMenu}>
                Copy menu
              </button>
            )}
            <button type="button" className={styles.btn} onClick={save} disabled={!campaign || !!current.savedId}>
              {current.savedId ? 'Saved' : 'Save to journal'}
            </button>
            <AddToSessionNoteButton dm={dm} onNotify={onNotify} text={sessionText()} />
            {campaign && (
              <button type="button" className={styles.btn} onClick={() => onOpenJournal(current.savedId)}>
                Open journal
              </button>
            )}
          </>
        )}
        {place && !campaign && <span className={styles.muted}>Create a campaign to save to its journal.</span>}
      </div>
      {place && current && (
        <div className={gen.npc} aria-label={kind === 'tavern' ? 'Generated tavern' : 'Generated shop'}>
          <h3 className={gen.headline} data-testid="place-name">
            {place.name}
          </h3>
          <span className={styles.muted}>
            {kind === 'tavern' ? 'A tavern' : `A ${tradeLabel(place.dmgType, current.kindId).toLowerCase()}`}, owned by {npcHeadline(place.owner)}.
          </span>
          <NpcCard
            npc={place.owner}
            onReroll={(part) =>
              onResult(
                withOpts({
                  place: { ...place, owner: rerollNpcPart(createDefaultRng(), place.owner, part) },
                  kindId: current.kindId,
                  menu: current.menu,
                  ownerStatBlock: current.ownerStatBlock,
                }),
              )
            }
            footer={
              ownerChoice && (
                <>
                <NpcStatBlockRow
                  suggestion={ownerChoice.suggestion}
                  value={ownerChoice.templateId}
                  label="Owner's stat block"
                  onOpenLibrary={onOpenLibrary}
                  onChange={(id) => onResult({ ...current, ownerStatBlock: id, savedId: undefined })}
                />
                <div className={styles.row}>
                  <AddToEncounterButton
                    dm={dm}
                    onNotify={onNotify}
                    npcName={place.owner.name}
                    statBlockKey={ownerChoice.ref?.key}
                    prepare={prepareOwner}
                    label="Add owner to encounter"
                  />
                </div>
                </>
              )
            }
          />
          <ShopMenuView
            menu={current.menu}
            noMenuText={place.dmgType && current.kindId === '' ? `The catalog has no shop like a ${place.dmgType.toLowerCase()}, so there is no price menu.` : undefined}
            onReplace={(itemId) => setMenu(replaceMenuItem(createDefaultRng(), current.menu, itemId))}
            onOpenPrices={onOpenPrices}
          />
        </div>
      )}
      <p className={styles.muted}>
        The names are made from word lists written for this app, not taken from a rulebook. Saving adds the owner and the{' '}
        {kind === 'tavern' ? 'tavern' : 'shop'} to the journal as two entries that link to each other.
      </p>
    </div>
  );
}
/** Tools for improvising: an NPC, a tavern, a shop, and the Dungeon Master's Guide 2024 tables. */
export function GeneratorsPage({ dm, onNotify, onOpenCampaign, onOpenJournal, onOpenLibrary, onOpenPrices, command, onCommandHandled, initialTableId, tableOpenKey }: GeneratorsPageProps) {
  const isNarrow = useMediaQuery('(max-width: 767px)');
  const [tab, setTab] = useState<Tab>('npc');
  // Each generator's last result lives here, so it survives switching tabs (and its saved-note id travels with it).
  const [npcResult, setNpcResult] = useState<NpcResult | null>(null);
  const [placeResults, setPlaceResults] = useState<Partial<Record<'tavern' | 'shop', PlaceResult>>>({});
  const [dmgResults, setDmgResults] = useState<Partial<Record<DmgGeneratorId, DmgResult>>>({});
  // A "roll a quick NPC" request waiting for the Quick NPC tab to mount and roll.
  const [npcRoll, setNpcRoll] = useState<DmCommandRequest | null>(null);
  const clearNpcRoll = () => setNpcRoll(null);
  // The last results replaced on each tab (session only, like the results above; they are not saved to the campaign).
  const [previous, setPrevious] = useState<Partial<Record<Tab, AnyResult[]>>>({});
  const currentOf = (t: Tab): AnyResult | null => (t === 'npc' ? npcResult : t === 'tavern' || t === 'shop' ? placeResults[t] ?? null : dmgResults[t] ?? null);
  const setCurrent = (t: Tab, r: AnyResult | null) => {
    if (t === 'npc') setNpcResult(r as NpcResult | null);
    else if (t === 'tavern' || t === 'shop') setPlaceResults((cur) => ({ ...cur, [t]: (r as PlaceResult | null) ?? undefined }));
    else setDmgResults((cur) => ({ ...cur, [t]: (r as DmgResult | null) ?? undefined }));
  };
  // A new roll files the result it replaces under Previous results.
  const keepCurrent = () => {
    const shown = currentOf(tab);
    if (shown) setPrevious((cur) => ({ ...cur, [tab]: pushPrevious(cur[tab] ?? [], shown) }));
  };
  const showPrevious = (index: number) => {
    const swapped = swapPrevious(previous[tab] ?? [], currentOf(tab), index);
    setPrevious((cur) => ({ ...cur, [tab]: swapped.list }));
    setCurrent(tab, swapped.current);
  };
  useDmCommand(command, onCommandHandled, (id) => {
    if (id !== 'roll-npc') return;
    setTab('npc');
    setNpcRoll({ id });
  });
  const campaign = activeCampaign(dm.data);
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Generators</h1>
          <div className={styles.muted}>
            {campaign ? campaign.name : 'No campaign yet'}
            {!campaign && (
              <>
                {' '}
                <button type="button" className={styles.btn} onClick={onOpenCampaign}>
                  Go to Campaign
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      <Card>
        <SectionHeader icon={Dices} title="Improvise" />
        {isNarrow ? (
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Generator</span>
            <select className={styles.input} value={tab} onChange={(e) => setTab(e.target.value as Tab)}>
              {TAB_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.tabs.map((id) => (
                    <option key={id} value={id}>
                      {tabLabel(id)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : (
          <AccessibleTabs
            ariaLabel="Generator"
            idBase="dm-gen"
            groups={TAB_GROUPS.map((g) => ({ label: g.label, tabs: g.tabs.map((id) => ({ id, label: tabLabel(id) })) }))}
            value={tab}
            onChange={setTab}
            className={gen.tabGroups}
            groupClassName={gen.tabGroup}
            groupLabelClassName={styles.fieldLabel}
            rowClassName={styles.tabs}
            tabClassName={styles.tab}
            activeTabClassName={styles.tabActive}
          />
        )}
        <div style={{ marginTop: 16 }} role="tabpanel" id={panelIdFor('dm-gen', tab)} aria-labelledby={isNarrow ? undefined : tabIdFor('dm-gen', tab)} aria-label={isNarrow ? tabLabel(tab) : undefined}>
          {tab === 'npc' && <NpcGenerator dm={dm} onNotify={onNotify} onOpenJournal={onOpenJournal} onOpenLibrary={onOpenLibrary} result={npcResult} onResult={setNpcResult} onRolling={keepCurrent} rollRequest={npcRoll} onRollHandled={clearNpcRoll} />}
          {tab === 'tavern' && (
            <PlaceGenerator key="tavern" kind="tavern" dm={dm} onNotify={onNotify} onOpenJournal={onOpenJournal} onOpenLibrary={onOpenLibrary} result={placeResults.tavern ?? null} onRolling={keepCurrent} onResult={(r) => setPlaceResults((cur) => ({ ...cur, tavern: r ?? undefined }))} />
          )}
          {tab === 'shop' && (
            <PlaceGenerator key="shop" kind="shop" dm={dm} onNotify={onNotify} onOpenJournal={onOpenJournal} onOpenLibrary={onOpenLibrary} onOpenPrices={onOpenPrices} result={placeResults.shop ?? null} onRolling={keepCurrent} onResult={(r) => setPlaceResults((cur) => ({ ...cur, shop: r ?? undefined }))} />
          )}
          {tab !== 'npc' && tab !== 'tavern' && tab !== 'shop' && (
            <DmgGenerator
              key={tab}
              id={tab}
              dm={dm}
              onNotify={onNotify}
              onOpenJournal={onOpenJournal}
              result={dmgResults[tab] ?? null}
              onRolling={keepCurrent}
              onResult={(r) => setDmgResults((cur) => ({ ...cur, [tab]: r ?? undefined }))}
            />
          )}
          <PreviousResults items={(previous[tab] ?? []).map((r) => previousLabel(tab, r))} onShow={showPrevious} />
        </div>
      </Card>
      <CustomTablesCard key={tableOpenKey} dm={dm} onNotify={onNotify} initialTableId={initialTableId} />
    </div>
  );
}
