import { useRef, useState } from 'react';
import { ScrollText, FolderOpen, ClipboardList, Download, Upload, Copy } from 'lucide-react';
import type { DmCampaign } from '../../types/dm';
import type { DmApi } from './dmApi';
import {
  activeCampaign,
  campaignExportFileName,
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  exportCampaignJson,
  importCampaignAsNew,
  isMemberStale,
  renameCampaign,
  restoreCampaign,
  setActiveCampaign,
  setCampaignNotes,
} from '../../logic/dm-campaign';
import { RULE_INFO, rulesOf, setRule } from '../../logic/dm-rules';
import {
  MINUTES_PER_DAY,
  advanceClock,
  bastionCountdown,
  calendarDate,
  clockOf,
  dayBreakdown,
  formatCalendarDate,
  formatDayLabel,
  formatTimeOfDay,
  markBastionTurn,
  advanceBastionTurn,
  setCalendar,
  timeBreakdown,
  undoLastAdvance,
} from '../../logic/dm-clock';
import { buildRecap, buildRecapText } from '../../logic/dm-recap';
import { parseDmData } from '../../logic/dm-sanitize';
import { clockNow } from '../../logic/dm-mode';
import { formatAgo } from '../../logic/dm-format';
import { getDmLastExportAt } from '../../storage/dm-backup';
import { takeSnapshot } from '../../storage/dm-snapshots';
import { dmCommandById, type DmCommandId, type DmCommandRequest } from '../../logic/dm-actions';
import { useDmCommand } from '../../hooks/useDmCommand';
import { useUndoToast } from '../../hooks/useUndoToast';
import { Card } from '../shared/Card';
import { CollapsibleSection } from '../shared/CollapsibleSection';
import { SectionHeader } from '../shared/SectionHeader';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { Toast } from '../shared/Toast';
import { CalculatedValue } from '../shared/CalculatedValue';
import { copyResultText, copyText } from './copyText';
import { downloadJson } from './downloadJson';
import { PACK_EXPORT_HINT, downloadCampaignPack } from './downloadCampaignPack';
import { CampaignPackDialog } from './CampaignPackDialog';
import { SessionZeroCard } from './SessionZeroCard';
import { HandoutsCard } from './HandoutsCard';
import styles from './dm.module.css';

interface CampaignPageProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  onOpenParty: () => void;
  /** A command from the palette or a per-page key, waiting for this page. */
  command?: DmCommandRequest | null;
  onCommandHandled?: () => void;
}

const newId = () => crypto.randomUUID();

/** Month lines typed as "Name, days" (one per line), and back. */
function monthsToText(months: { name: string; days: number }[]): string {
  return months.map((m) => `${m.name}, ${m.days}`).join('\n');
}
function textToMonths(text: string): { name: string; days: number }[] {
  return text
    .split('\n')
    .map((line) => {
      const at = line.lastIndexOf(',');
      if (at < 0) return { name: line.trim(), days: 30 };
      return { name: line.slice(0, at).trim(), days: Number(line.slice(at + 1).trim()) };
    })
    .filter((m) => m.name !== '');
}

/** Editor for the optional calendar. Keyed by campaign so each campaign starts from its own saved calendar. */
function CalendarEditor({
  campaign,
  onSave,
}: {
  campaign: DmCampaign;
  onSave: (months: { name: string; days: number }[], cal: { startYear: number; startMonth: number; startDay: number }) => void;
}) {
  const saved = clockOf(campaign).calendar;
  const [text, setText] = useState(saved ? monthsToText(saved.months) : '');
  const [year, setYear] = useState(String(saved?.startYear ?? 0));
  const [month, setMonth] = useState(String(saved?.startMonth ?? 0));
  const [day, setDay] = useState(String(saved?.startDay ?? 1));
  return (
    <div className={styles.stack} data-testid="calendar-editor">
      <h3 className={styles.subHeading}>Calendar (optional)</h3>
        <p className={styles.muted}>
          No calendar is built in. Type your own months, one per line as "Name, days", to show dates. Leave it empty to show
          day numbers only.
        </p>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Months</span>
          <textarea
            className={`${styles.textarea} ${styles.textareaShort}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Calendar months"
          />
        </label>
        <div className={styles.row}>
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Start year</span>
            <input className={styles.input} type="number" value={year} onChange={(e) => setYear(e.target.value)} />
          </label>
          <label className={`${styles.field} ${styles.fieldSm}`}>
            <span className={styles.fieldLabel}>Start month</span>
            <select className={styles.input} value={month} onChange={(e) => setMonth(e.target.value)}>
              {textToMonths(text).map((m, i) => (
                <option key={`${m.name}-${i}`} value={String(i)}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className={`${styles.field} ${styles.fieldXs}`}>
            <span className={styles.fieldLabel}>Start day</span>
            <input className={styles.input} type="number" min={1} value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={() => onSave(textToMonths(text), { startYear: Number(year), startMonth: Number(month), startDay: Number(day) })}
          >
            Save calendar
          </button>
        </div>
    </div>
  );
}
/** Campaign name and notes, prep dashboard, clock, a Campaign setup fold (optional rules, calendar, Session Zero, handouts), and the list of campaigns on this device. */
export function CampaignPage({ dm, onNotify, onOpenParty, command, onCommandHandled }: CampaignPageProps) {
  const campaign = activeCampaign(dm.data);
  const [newName, setNewName] = useState('');
  const [deleting, setDeleting] = useState<DmCampaign | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [customDays, setCustomDays] = useState('');
  const [now] = useState(clockNow);
  const [includeSessionZero, setIncludeSessionZero] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const undoToast = useUndoToast();

  const create = () => {
    dm.update((d) => createCampaign(d, { id: crypto.randomUUID(), name: newName, now: Date.now() }));
    setNewName('');
    onNotify('Campaign created.');
  };

  const exportCampaign = (c: DmCampaign) => {
    const json = exportCampaignJson(dm.data, c.id, includeSessionZero);
    if (!json) return;
    downloadJson(campaignExportFileName(c.name, new Date()), json);
    onNotify(`"${c.name}" exported as its own file.`);
  };

  const exportPack = (c: DmCampaign) => onNotify(downloadCampaignPack(dm.data, c));

  const duplicate = (c: DmCampaign) => {
    dm.update((d) => duplicateCampaign(d, c.id, { newId, now: Date.now() }));
    onNotify(`"${c.name}" duplicated. The copy is open now.`);
  };

  const copyRecap = async () => {
    if (!campaign) return;
    onNotify(copyResultText(await copyText(buildRecapText(campaign))));
  };

  // Only commands that belong to this page are taken; one meant for another page stays pending while the shell navigates.
  const ownCommand = command && dmCommandById(command.id)?.page === 'campaign' ? command : null;
  useDmCommand(ownCommand, onCommandHandled, (id: DmCommandId) => {
    if (id === 'import-campaign-pack') {
      setPackOpen(true);
      return;
    }
    if (!campaign) return;
    if (id === 'copy-recap') void copyRecap();
    else if (id === 'export-campaign') exportCampaign(campaign);
    else if (id === 'export-campaign-pack') exportPack(campaign);
    else if (id === 'duplicate-campaign') duplicate(campaign);
  });

  const importAsNew = async (file: File | undefined) => {
    setImportError(null);
    if (!file) return;
    const parsed = parseDmData(await file.text());
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    if (parsed.data.campaigns.length === 0) {
      setImportError('That file holds no campaigns.');
      return;
    }
    await takeSnapshot(dm.data, 'Before import as new campaign', Date.now());
    const result = importCampaignAsNew(dm.data, parsed.data, { newId, now: Date.now() });
    dm.replace(result.data);
    onNotify(`Imported ${result.added} ${result.added === 1 ? 'campaign' : 'campaigns'} as new. Your other campaigns are unchanged.`);
  };

  const confirmDelete = async (target: DmCampaign) => {
    const index = dm.data.campaigns.findIndex((c) => c.id === target.id);
    const wasActive = campaign?.id === target.id;
    // A compressed copy is kept first, so the delete can be recovered later from Settings if it was a mistake.
    await takeSnapshot(dm.data, `Before deleting "${target.name}"`, Date.now());
    dm.update((d) => deleteCampaign(d, target.id));
    undoToast.show(`"${target.name}" deleted`, target, index, (item, at) => {
      dm.update((d) => restoreCampaign(d, item as DmCampaign, at, wasActive));
    });
  };

  // ------------------------------------------------------------ dashboard
  const recap = campaign ? buildRecap(campaign) : undefined;
  const staleMembers = campaign ? campaign.party.filter((m) => isMemberStale(m, now)) : [];
  const lastExportAt = getDmLastExportAt();

  // ---------------------------------------------------------------- clock
  const clock = clockOf(campaign);
  const rules = rulesOf(campaign);
  const advance = (minutes: number, label: string) => {
    if (!campaign) return;
    dm.update((d) => advanceClock(d, campaign.id, minutes, label, Date.now()));
  };
  const countdown = rules.bastions ? bastionCountdown(clock) : null;
  const date = clock.calendar ? formatCalendarDate(calendarDate(clock.calendar, clock.day)) : null;
  const customDaysValue = Math.trunc(Number(customDays));
  const lastEntry = clock.log.at(-1);

  const saveCalendar = (months: { name: string; days: number }[], start: { startYear: number; startMonth: number; startDay: number }) => {
    if (!campaign) return;
    if (months.length === 0) {
      dm.update((d) => setCalendar(d, campaign.id, undefined, Date.now()));
      onNotify('Calendar removed. The clock shows plain day numbers.');
      return;
    }
    dm.update((d) => setCalendar(d, campaign.id, { months, ...start }, Date.now()));
    onNotify('Calendar saved.');
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Campaign</h1>
      {campaign && recap && (
        <Card>
          <SectionHeader icon={ClipboardList} title="Prep dashboard" />
          <div className={styles.stack} data-testid="prep-dashboard">
            <div className={styles.row}>
              <span className={styles.muted}>
                {recap.session
                  ? `Latest session: ${recap.session.title}.`
                  : 'No session notes yet. Start one in the Journal and its recap will show here.'}
              </span>
              <button type="button" className={styles.btn} onClick={() => void copyRecap()}>
                <Copy size={16} aria-hidden="true" /> Copy recap
              </button>
            </div>
            <div className={styles.dashGrid}>
              {recap.recap !== '' && (
                <div className={styles.dashItem}>
                  <span className={styles.fieldLabel}>{recap.usedFallback ? 'Latest session text' : 'Recap'}</span>
                  <p className={styles.dashText}>{recap.recap}</p>
                </div>
              )}
              {recap.looseEnds !== '' && (
                <div className={styles.dashItem}>
                  <span className={styles.fieldLabel}>Loose ends</span>
                  <p className={styles.dashText}>{recap.looseEnds}</p>
                </div>
              )}
              {recap.nextTime !== '' && (
                <div className={styles.dashItem}>
                  <span className={styles.fieldLabel}>Next time</span>
                  <p className={styles.dashText}>{recap.nextTime}</p>
                </div>
              )}
              <div className={styles.dashItem}>
                <span className={styles.fieldLabel}>Open quests</span>
                <p className={styles.dashText}>{recap.openQuests.length > 0 ? recap.openQuests.join('\n') : 'None'}</p>
              </div>
              <div className={styles.dashItem}>
                <span className={styles.fieldLabel}>Last encounter</span>
                <p className={styles.dashText}>{recap.lastEncounter ?? 'None yet'}</p>
              </div>
              <div className={styles.dashItem}>
                <span className={styles.fieldLabel}>Party snapshots</span>
                <p className={styles.dashText}>
                  {staleMembers.length > 0
                    ? `Out of date: ${staleMembers.map((m) => m.name).join(', ')}`
                    : campaign.party.length > 0
                      ? 'All up to date'
                      : 'No party members'}
                </p>
              </div>
              <div className={styles.dashItem}>
                <span className={styles.fieldLabel}>Last backup</span>
                <p className={styles.dashText}>{lastExportAt === null ? 'Never exported' : formatAgo(lastExportAt, now)}</p>
              </div>
            </div>
          </div>
        </Card>
      )}
      {campaign && (
        <Card>
          <SectionHeader icon={ScrollText} title="Current campaign" />
          <div className={styles.stack}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Name</span>
              {/* Uncommitted text lives in the input; it is saved on blur or Enter. */}
              <input
                key={campaign.id}
                className={styles.input}
                defaultValue={campaign.name}
                maxLength={80}
                onBlur={(e) => {
                  const value = e.currentTarget.value;
                  if (value.trim() === '') e.currentTarget.value = campaign.name;
                  else dm.update((d) => renameCampaign(d, campaign.id, value, Date.now()));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Campaign summary</span>
              <span className={styles.muted}>A short overview of the campaign. Session logs, NPCs and places go in the Journal.</span>
              <textarea
                key={`notes-${campaign.id}`}
                className={styles.textarea}
                defaultValue={campaign.notes}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  dm.update((d) => setCampaignNotes(d, campaign.id, value, Date.now()));
                }}
              />
            </label>
            <div className={styles.row}>
              <span className={styles.muted}>
                {campaign.party.length} party {campaign.party.length === 1 ? 'member' : 'members'}
              </span>
              <button type="button" className={styles.btn} onClick={onOpenParty}>
                Open party
              </button>
            </div>
            <h3 className={styles.subHeading}>Campaign clock</h3>
            <div className={styles.stack} data-testid="campaign-clock">
              <div className={styles.clockReadout}>
                <CalculatedValue label="Day" breakdown={dayBreakdown(clock)}>
                  {formatDayLabel(clock.day)}
                </CalculatedValue>
                <CalculatedValue label="Time of day" breakdown={timeBreakdown(clock)}>
                  {formatTimeOfDay(clock.minutes)}
                </CalculatedValue>
                {date && <span className={styles.muted}>{date}</span>}
              </div>
              {rules.bastions && (
                <div className={styles.row}>
                  {countdown ? (
                    <span>
                      Next Bastion turn in{' '}
                      <CalculatedValue label="Days until the next Bastion turn" breakdown={countdown}>
                        {countdown.total <= 0 ? 'now (due)' : `${countdown.total} ${countdown.total === 1 ? 'day' : 'days'}`}
                      </CalculatedValue>
                    </span>
                  ) : (
                    <span className={styles.muted}>No Bastion turn recorded yet.</span>
                  )}
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => dm.update((d) => markBastionTurn(d, campaign.id, Date.now()))}
                  >
                    Bastion turn taken today
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => dm.update((d) => advanceBastionTurn(d, campaign.id, Date.now()))}
                  >
                    Advance 7 days for a Bastion turn
                  </button>
                </div>
              )}
              <div className={styles.row}>
                <button type="button" className={styles.btn} onClick={() => advance(60, '+1 hour')}>
                  +1 hour
                </button>
                <button type="button" className={styles.btn} onClick={() => advance(8 * 60, '+8 hours')}>
                  +8 hours
                </button>
                <button type="button" className={styles.btn} onClick={() => advance(MINUTES_PER_DAY, '+1 day')}>
                  +1 day
                </button>
                <button type="button" className={styles.btn} onClick={() => advance(7 * MINUTES_PER_DAY, '+7 days')}>
                  +7 days
                </button>
                <label className={`${styles.field} ${styles.fieldXs}`}>
                  <span className={styles.fieldLabel}>Days</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={1}
                    value={customDays}
                    onChange={(e) => setCustomDays(e.target.value)}
                    aria-label="Custom number of days"
                  />
                </label>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={!(customDaysValue >= 1)}
                  onClick={() => {
                    advance(customDaysValue * MINUTES_PER_DAY, `+${customDaysValue} days`);
                    setCustomDays('');
                  }}
                >
                  Advance days
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={!lastEntry || lastEntry.prevDay === undefined}
                  onClick={() => dm.update((d) => undoLastAdvance(d, campaign.id, Date.now()))}
                >
                  Undo last advance
                </button>
              </div>
              {clock.log.length > 0 && (
                <ul className={styles.logList} aria-label="Recent clock advances">
                  {clock.log
                    .slice(-5)
                    .reverse()
                    .map((e, i) => (
                      <li key={`${e.at}-${i}`}>
                        {e.label}: {formatDayLabel(e.day)}, {formatTimeOfDay(e.minutes)} ({formatAgo(e.at, now)})
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </Card>
      )}
      {campaign && (
        <CollapsibleSection title="Campaign setup" storageKey="dnd-collapse-dm-campaign-setup" defaultExpanded={false}>
          <div className={styles.stack} data-testid="campaign-setup">
            <p className={styles.muted}>Optional rules, the calendar, Session Zero and handouts for this campaign.</p>
            <div className={styles.stack}>
              <h3 className={styles.subHeading}>Optional rules</h3>
              <p className={styles.muted}>
                These rules are optional and off by default for each campaign. Turning one off hides its tools and keeps what you
                entered.
              </p>
              {RULE_INFO.map((r) => (
                <div key={r.id} className={`${styles.settingRow} ${styles.settingRowTop}`}>
                  <span className={styles.settingLabel}>
                    <span className={styles.settingName}>{r.label}</span>
                    <span className={styles.settingHint}>
                      {r.description} Source: {r.citation}.
                    </span>
                  </span>
                  <label className={styles.toggleControl}>
                    <input
                      type="checkbox"
                      checked={rules[r.id]}
                      aria-label={`${r.label} (optional rule)`}
                      onChange={(e) => dm.update((d) => setRule(d, campaign.id, r.id, e.target.checked, Date.now()))}
                    />
                    <span>{rules[r.id] ? 'On' : 'Off'}</span>
                  </label>
                </div>
              ))}
            </div>
            <CalendarEditor key={campaign.id} campaign={campaign} onSave={saveCalendar} />
            <SessionZeroCard dm={dm} campaign={campaign} />
            <HandoutsCard dm={dm} campaign={campaign} onNotify={onNotify} />
          </div>
        </CollapsibleSection>
      )}
      <Card>
        <SectionHeader icon={FolderOpen} title="Campaigns" />
        <div className={styles.stack}>
          <label className={styles.row}>
            <input
              type="checkbox"
              checked={includeSessionZero}
              onChange={(e) => setIncludeSessionZero(e.target.checked)}
            />
            Include private Session Zero notes when exporting a campaign
          </label>
          {dm.data.campaigns.length === 0 ? (
            <p className={styles.muted}>No campaigns yet. Name one below to start tracking a party.</p>
          ) : (
            <ul className={styles.campaignList}>
              {dm.data.campaigns.map((c) => {
                const isActive = c.id === campaign?.id;
                return (
                  <li key={c.id} className={`${styles.campaignItem} ${isActive ? styles.campaignItemActive : ''}`}>
                    <span>
                      <span className={styles.campaignName}>{c.name}</span>
                      <span className={styles.muted}>
                        {' '}
                        · {c.party.length} {c.party.length === 1 ? 'member' : 'members'}
                      </span>
                    </span>
                    <span className={styles.row}>
                      {isActive ? (
                        <span className={styles.muted}>Open now</span>
                      ) : (
                        <button
                          type="button"
                          className={styles.btn}
                          onClick={() => dm.update((d) => setActiveCampaign(d, c.id))}
                          aria-label={`Open campaign ${c.name}`}
                        >
                          Open
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => exportCampaign(c)}
                        aria-label={`Export campaign ${c.name}`}
                      >
                        <Download size={16} aria-hidden="true" /> Export
                      </button>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => exportPack(c)}
                        aria-label={`Export campaign pack for ${c.name}`}
                        title={PACK_EXPORT_HINT}
                      >
                        <Download size={16} aria-hidden="true" /> Export campaign pack
                      </button>
                      <button
                        type="button"
                        className={styles.btn}
                        onClick={() => duplicate(c)}
                        aria-label={`Duplicate campaign ${c.name}`}
                      >
                        <Copy size={16} aria-hidden="true" /> Duplicate
                      </button>
                      <button
                        type="button"
                        className={styles.btnDanger}
                        onClick={() => setDeleting(c)}
                        aria-label={`Delete campaign ${c.name}`}
                      >
                        Delete
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={() => fileRef.current?.click()}>
              <Upload size={16} aria-hidden="true" /> Import as new campaign
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              aria-label="Campaign file to import"
              onChange={(e) => {
                void importAsNew(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <span className={styles.muted}>Adds the campaigns in a file next to yours. Nothing is replaced.</span>
          </div>
          <div className={styles.row}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => setPackOpen(true)}
              title="Open the dialog that imports a campaign pack (places, NPCs, quests and encounters written by Claude) into this campaign or a new one."
            >
              <Upload size={16} aria-hidden="true" /> Import campaign pack
            </button>
            <span className={styles.muted}>Adds the material from a pack made by Claude. You see a report first.</span>
          </div>
          {importError && (
            <p className={styles.error} role="alert">
              {importError}
            </p>
          )}
          <form
            className={styles.row}
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
          >
            <label className={styles.field}>
              <span className={styles.fieldLabel}>New campaign name</span>
              <input
                className={styles.input}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={80}
                placeholder="For example: Curse of the Ember Throne"
              />
            </label>
            <button type="submit" className={`${styles.btnPrimary} ${styles.alignEnd}`}>
              Create campaign
            </button>
          </form>
        </div>
      </Card>
      {deleting && (
        <ConfirmDialog
          title="Delete campaign"
          message={`Delete "${deleting.name}", its notes and its ${deleting.party.length} party ${deleting.party.length === 1 ? 'member' : 'members'}? You can undo this for a few seconds afterwards, and a recent copy is kept in Settings. Export your DM data from Settings first if you want a file copy.`}
          confirmLabel="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const target = deleting;
            setDeleting(null);
            void confirmDelete(target);
          }}
        />
      )}
      {packOpen && <CampaignPackDialog dm={dm} onNotify={onNotify} onClose={() => setPackOpen(false)} />}
      <Toast
        message={undoToast.pending?.message ?? null}
        duration={5000}
        action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
      />
    </div>
  );
}
