import { useEffect, useRef, useState } from 'react';
import { Copy, Download, FileDown, Upload } from 'lucide-react';
import type { DmData } from '../../types/dm';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { PACK_LIMITS, readPack, type PackFile, type PackIssue } from '../../logic/dm-pack';
import {
  PACK_UNDO_LABEL,
  PLAN_ENTITY_TYPES,
  applyPackPlan,
  checkQuota,
  duplicatesOf,
  planIssues,
  planPackImport,
  planTotals,
  setAllDuplicates,
  setDuplicateAction,
  type DuplicateChoice,
  type PackApplySummary,
  type PackPlan,
  type PlanEntityType,
} from '../../logic/dm-pack-import';
import { saveDmData } from '../../storage/dm-store';
import { estimateDmStorage, formatBytes, takeSnapshot } from '../../storage/dm-snapshots';
import { PACK_CLAUDE_PROMPT, PACK_FORMAT_GUIDE, PACK_SAMPLE_JSON } from '../../data/dm-pack-texts';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { CalculatedValue } from '../shared/CalculatedValue';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { copyResultText, copyText } from './copyText';
import { downloadJson } from './downloadJson';
import { downloadText } from './downloadText';
import { PACK_EXPORT_HINT, downloadCampaignPack } from './downloadCampaignPack';
import styles from './dm.module.css';
import pack from './campaignPack.module.css';

interface CampaignPackDialogProps {
  dm: DmApi;
  onClose: () => void;
  onNotify: (text: string) => void;
}

const TYPE_LABELS: Record<PlanEntityType, string> = {
  place: 'Places',
  npc: 'NPCs',
  quest: 'Quests',
  faction: 'Factions',
  session: 'Sessions',
  note: 'Notes',
  monster: 'Monsters',
  table: 'Tables',
  encounter: 'Encounters',
  thread: 'Story threads',
  route: 'Routes',
};

const CHOICES: { value: DuplicateChoice; label: string }[] = [
  { value: 'skip', label: 'Skip' },
  { value: 'overwrite', label: 'Overwrite' },
  { value: 'keepBoth', label: 'Keep both' },
];

const STORAGE_FULL = 'There is not enough browser storage left. Nothing was imported.';
const newId = () => crypto.randomUUID();
const sum = (r: Record<PlanEntityType, number>) => PLAN_ENTITY_TYPES.reduce((n, t) => n + r[t], 0);

type Target = 'current' | 'new';

interface Done {
  summary: PackApplySummary;
  before: DmData;
  undone: boolean;
}

/** Import a campaign pack: choose or paste it, read the report, settle duplicates, pick the target, confirm, undo. */
export function CampaignPackDialog({ dm, onClose, onNotify }: CampaignPackDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useFocusTrap(ref, true);
  useBodyScrollLock(true);
  const campaign = activeCampaign(dm.data);
  const [text, setText] = useState('');
  const [readError, setReadError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ pack: PackFile; issues: PackIssue[] } | null>(null);
  const [plan, setPlan] = useState<PackPlan | null>(null);
  const [target, setTarget] = useState<Target>(campaign ? 'current' : 'new');
  const [storageFailed, setStorageFailed] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [discarding, setDiscarding] = useState(false);

  // Work that would be lost: a pack is loaded and has not been imported yet.
  const dirty = loaded !== null && done === null;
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

  const makePlan = (p: PackFile, issues: PackIssue[], which: Target, previous?: PackPlan | null): PackPlan => {
    let next = planPackImport(dm.data, which === 'current' && campaign ? campaign.id : null, p, {
      newId,
      now: Date.now(),
      issues,
    });
    // Keep the duplicate choices already made when only the target changes.
    for (const e of previous ? duplicatesOf(previous) : []) next = setDuplicateAction(next, e.packId, e.action as DuplicateChoice);
    return next;
  };

  /** One path for a file and for pasted text. */
  const check = (input: string) => {
    setApplyError(null);
    setStorageFailed(null);
    const result = readPack(input);
    if (!result.ok) {
      setReadError(result.error);
      setLoaded(null);
      setPlan(null);
      return;
    }
    setReadError(null);
    setLoaded({ pack: result.pack, issues: result.issues });
    setPlan(makePlan(result.pack, result.issues, target));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    // UTF-8 uses at most 3 bytes per character in the BMP, so anything larger cannot fit the character limit.
    if (file.size > PACK_LIMITS.maxChars * 3) {
      setReadError(`That file is larger than the ${formatBytes(PACK_LIMITS.maxChars)} limit for a campaign pack.`);
      setLoaded(null);
      setPlan(null);
      return;
    }
    check(await file.text());
  };

  const changeTarget = (which: Target) => {
    setTarget(which);
    if (loaded) setPlan((prev) => makePlan(loaded.pack, loaded.issues, which, prev));
  };

  const confirm = async () => {
    if (!plan || busy) return;
    setBusy(true);
    setApplyError(null);
    setStorageFailed(null);
    try {
      const before = dm.data;
      const at = Date.now();
      const result = applyPackPlan(before, plan, { newId, now: at });
      if (!result.ok) {
        setApplyError(result.error);
        return;
      }
      if (checkQuota(result.data) !== undefined) {
        setStorageFailed(STORAGE_FULL);
        return;
      }
      await takeSnapshot(before, PACK_UNDO_LABEL, at);
      // Saved first: the open data only changes when the browser accepted the write.
      if (!saveDmData(result.data).ok) {
        setStorageFailed(STORAGE_FULL);
        return;
      }
      dm.replace(result.data);
      setDone({ summary: result.summary, before, undone: false });
      onNotify(`Imported ${sum(result.summary.created) + sum(result.summary.overwritten)} items from the campaign pack.`);
    } finally {
      setBusy(false);
    }
  };

  const undo = () => {
    if (!done || done.undone) return;
    dm.replace(done.before);
    setDone({ ...done, undone: true });
  };

  const copyInstructions = async () => onNotify(copyResultText(await copyText(PACK_CLAUDE_PROMPT)));

  const totals = plan ? planTotals(plan) : null;
  const importable = totals ? totals.create + totals.overwrite + totals.keepBoth : 0;
  const issues = plan ? planIssues(plan) : [];
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const duplicates = plan ? duplicatesOf(plan) : [];
  const statBlockNotes = plan
    ? plan.entities.filter((e) => e.type === 'npc' && (e.statBlock?.source === 'suggested' || e.statBlock?.source === 'unresolved'))
    : [];
  const storage = estimateDmStorage();

  return (
    <>
      <div className={styles.overlay} onClick={requestClose} role="dialog" aria-modal="true" aria-label="Import campaign pack">
        <div ref={ref} className={`${styles.dialog} ${pack.wide}`} onClick={(e) => e.stopPropagation()}>
          <h2 className={styles.dialogTitle}>Import campaign pack</h2>
          {done ? (
            <div className={styles.stack}>
              <p role="status" aria-live="polite" data-testid="pack-summary-status">
                {done.undone
                  ? 'Import undone. Your campaigns are back as they were.'
                  : `Imported into "${done.summary.campaignName}".`}
              </p>
              {!done.undone && <SummaryView summary={done.summary} />}
              <div className={styles.dialogActions}>
                <button type="button" className={styles.btn} onClick={undo} disabled={done.undone}>
                  Undo import
                </button>
                <button type="button" className={styles.btnPrimary} onClick={onClose}>
                  Close
                </button>
              </div>
            </div>
          ) : (
            <>
              <section className={pack.section} aria-label="Get a pack">
                <p className={styles.muted}>
                  A campaign pack is a JSON file that Claude writes for you: places, NPCs, quests, encounters and more. Nothing is
                  saved until you press Import.
                </p>
                <div className={pack.guideButtons}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => void copyInstructions()}
                    title="Copies the instructions to paste at the start of a Claude conversation, so Claude writes campaign packs in this format."
                  >
                    <Copy size={16} aria-hidden="true" /> Copy instructions for Claude
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => downloadText('DM-IMPORT-FORMAT.md', PACK_FORMAT_GUIDE, 'text/markdown')}
                    title="Downloads the full description of the campaign pack format (DM-IMPORT-FORMAT.md) to read or to give to Claude."
                  >
                    <FileDown size={16} aria-hidden="true" /> Download format guide
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => downloadJson('dm-campaign-pack-example.campaign-pack.json', PACK_SAMPLE_JSON)}
                    title="Downloads a small example pack with one of every kind of entry. You can import it to see how a pack looks."
                  >
                    <Download size={16} aria-hidden="true" /> Download example pack
                  </button>
                </div>
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => fileRef.current?.click()}
                    title="Choose a campaign pack file (.json) from your device. It is checked, not imported."
                  >
                    <Upload size={16} aria-hidden="true" /> Choose a file
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    aria-label="Campaign pack file"
                    onChange={(e) => {
                      void onFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Or paste the pack text</span>
                  <textarea
                    className={`${styles.textarea} ${pack.pasteArea}`}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    spellCheck={false}
                    placeholder="Paste Claude's answer here. A code block around the JSON is fine."
                  />
                </label>
                <div className={styles.row}>
                  <button type="button" className={styles.btnPrimary} onClick={() => check(text)} disabled={text.trim() === ''}>
                    Check pack
                  </button>
                </div>
                {readError && (
                  <p className={styles.error} role="alert">
                    {readError}
                  </p>
                )}
              </section>

              {plan && totals && loaded && (
                <>
                  <section className={pack.section} aria-label="Report" aria-live="polite" data-testid="pack-report">
                    <h3 className={pack.sectionTitle}>
                      {loaded.pack.title !== '' ? `Report: ${loaded.pack.title}` : 'Report'}
                    </h3>
                    <ul className={pack.counts} aria-label="Entries in the pack">
                      {PLAN_ENTITY_TYPES.filter((t) => plan.counts[t] > 0).map((t) => (
                        <li key={t}>
                          {TYPE_LABELS[t]}: {plan.counts[t]}
                        </li>
                      ))}
                    </ul>
                    {importable === 0 && <p>Nothing in this pack can be imported.</p>}
                    <p>
                      Will be written:{' '}
                      <CalculatedValue
                        label="Entries that will be written"
                        breakdown={{
                          total: importable,
                          components: [
                            { label: 'New', value: totals.create },
                            { label: 'Overwritten', value: totals.overwrite },
                            { label: 'Kept as a second copy', value: totals.keepBoth },
                          ],
                          note: `${totals.skip} skipped`,
                        }}
                      />
                      {', '}
                      skipped: {totals.skip}
                    </p>
                    {statBlockNotes.length > 0 && (
                      <div>
                        <h4 className={pack.sectionTitle}>Stat blocks chosen or not found</h4>
                        <ul className={pack.issueList}>
                          {statBlockNotes.map((e) => (
                            <li key={e.packId}>
                              {e.title}: {e.statBlock?.source === 'suggested' ? `suggested ${e.statBlock.label}` : e.statBlock?.label}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {errors.length > 0 && (
                      <div>
                        <h4 className={pack.sectionTitle}>Errors ({errors.length})</h4>
                        <ul className={pack.issueList} aria-label="Errors">
                          {errors.map((i, n) => (
                            <li key={n}>
                              {i.path !== '' && <span className={pack.issuePath}>{i.path}: </span>}
                              {i.message}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {warnings.length > 0 && (
                      <div>
                        <h4 className={pack.sectionTitle}>Warnings ({warnings.length})</h4>
                        <ul className={pack.issueList} aria-label="Warnings">
                          {warnings.map((i, n) => (
                            <li key={n}>
                              {i.path !== '' && <span className={pack.issuePath}>{i.path}: </span>}
                              {i.message}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>

                  {duplicates.length > 0 && (
                    <section className={pack.section} aria-label="Duplicates">
                      <h3 className={pack.sectionTitle}>Already in your campaign ({duplicates.length})</h3>
                      <div className={styles.row}>
                        <button
                          type="button"
                          className={styles.btn}
                          onClick={() => setPlan((p) => (p ? setAllDuplicates(p, 'overwrite') : p))}
                          title="Replace every existing entry listed below with the one from the pack. Links to them keep working."
                        >
                          Overwrite all duplicates
                        </button>
                        <button
                          type="button"
                          className={styles.btn}
                          onClick={() => setPlan((p) => (p ? setAllDuplicates(p, 'skip') : p))}
                          title="Leave every existing entry listed below as it is and do not import the pack's version."
                        >
                          Skip all duplicates
                        </button>
                      </div>
                      <ul className={pack.dupList}>
                        {duplicates.map((e) => (
                          <li key={e.packId}>
                            <fieldset className={pack.dupRow} aria-label={`${e.title} already exists`}>
                              <legend>
                                {TYPE_LABELS[e.type]}: {e.title}
                                {e.duplicateVia !== undefined
                                  ? ` (matches ${e.duplicateTitle} through the name "${e.duplicateVia}")`
                                  : e.duplicateTitle && e.duplicateTitle !== e.title
                                    ? ` (matches ${e.duplicateTitle})`
                                    : ''}
                              </legend>
                              <div className={pack.choices}>
                                {CHOICES.map((c) => (
                                  <label key={c.value} className={pack.choice}>
                                    <input
                                      type="radio"
                                      name={`dup-${e.packId}`}
                                      checked={e.action === c.value}
                                      onChange={() => setPlan((p) => (p ? setDuplicateAction(p, e.packId, c.value) : p))}
                                    />
                                    {c.label}
                                  </label>
                                ))}
                              </div>
                            </fieldset>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <fieldset className={pack.section}>
                    <legend className={pack.sectionTitle}>Where to import</legend>
                    {campaign && (
                      <label className={pack.choice}>
                        <input type="radio" name="pack-target" checked={target === 'current'} onChange={() => changeTarget('current')} />
                        Import into this campaign ({campaign.name})
                      </label>
                    )}
                    <label className={pack.choice}>
                      <input type="radio" name="pack-target" checked={target === 'new'} onChange={() => changeTarget('new')} />
                      Create a new campaign from the pack
                    </label>
                  </fieldset>

                  {(storageFailed || applyError) && (
                    <div role="alert" className={styles.error}>
                      <p>{storageFailed ?? applyError}</p>
                      {storageFailed && (
                        <p>
                          Browser storage: {formatBytes(storage.totalBytes)} of {formatBytes(storage.budgetBytes)} used. Export your
                          data from Settings and remove campaigns or custom monsters you no longer need.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
              <div className={styles.dialogActions}>
                {campaign && (
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => onNotify(downloadCampaignPack(dm.data, campaign))}
                    aria-label={`Export campaign pack for ${campaign.name}`}
                    title={PACK_EXPORT_HINT}
                  >
                    <Download size={16} aria-hidden="true" /> Export campaign pack
                  </button>
                )}
                <button type="button" className={styles.btn} onClick={requestClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => void confirm()}
                  disabled={!plan || importable === 0 || busy}
                  title="Writes the entries listed in the report to your data. You can undo it right afterwards."
                >
                  Import
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {discarding && (
        <ConfirmDialog
          title="Discard pack"
          message="Close without importing? The pack you loaded is not saved anywhere."
          confirmLabel="Discard"
          onCancel={() => setDiscarding(false)}
          onConfirm={() => {
            setDiscarding(false);
            onClose();
          }}
        />
      )}
    </>
  );
}

function SummaryView({ summary }: { summary: PackApplySummary }) {
  const created = sum(summary.created);
  const overwritten = sum(summary.overwritten);
  const skipped = sum(summary.skipped);
  const warnings = sum(summary.warnings);
  return (
    <div className={styles.stack} data-testid="pack-summary">
      <p>
        Created{' '}
        <CalculatedValue
          label="Entries created"
          breakdown={{
            total: created,
            components: PLAN_ENTITY_TYPES.map((t) => ({ label: TYPE_LABELS[t], value: summary.created[t] })),
          }}
        />
        , overwritten {overwritten}, skipped {skipped}, warnings {warnings}.
        {summary.statBlocksCreated > 0 && ` ${summary.statBlocksCreated} editable stat blocks were made in your Library.`}
      </p>
      <ul className={pack.counts} aria-label="Result by type">
        {PLAN_ENTITY_TYPES.filter((t) => summary.created[t] + summary.overwritten[t] + summary.skipped[t] > 0).map((t) => (
          <li key={t}>
            {TYPE_LABELS[t]}: {summary.created[t]} created, {summary.overwritten[t]} overwritten, {summary.skipped[t]} skipped
            {summary.warnings[t] > 0 ? `, ${summary.warnings[t]} warnings` : ''}
          </li>
        ))}
      </ul>
      {summary.issues.length > 0 && (
        <ul className={pack.issueList} aria-label="Import notes">
          {summary.issues.map((i, n) => (
            <li key={n}>
              {i.path !== '' && <span className={pack.issuePath}>{i.path}: </span>}
              {i.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
