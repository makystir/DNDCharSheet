/**
 * The prep dashboard's "Previously on" recap: the latest session note's Recap, Loose ends and Next time sections,
 * the open quests and the last encounter. DM bookkeeping, not a game rule. Pure: nothing here reads the clock.
 *
 * Sections are found by the headings `SESSION_TEMPLATE` starts a session note with ("Recap:", "Loose ends:",
 * "Next time:"), case-insensitively and with or without the colon. When the DM has deleted all three headings the
 * start of the note's text is used instead, so the recap is never empty because of editing.
 */
import type { DmCampaign, DmNote } from '../types/dm';
import { sortNotes } from './dm-journal';

export const RECAP_HEADINGS = ['Recap', 'What happened', 'Loose ends', 'Next time'] as const;
/** How much of a session note is used when none of the three headings is present. */
export const FALLBACK_CHARS = 600;

/** The session with the highest number (ties go to the one edited last), or undefined. */
export function latestSession(journal: readonly DmNote[]): DmNote | undefined {
  return sortNotes(
    journal.filter((n) => n.kind === 'session'),
    'session',
  )[0];
}

function headingOf(line: string): string | undefined {
  const m = /^\s*([A-Za-z][A-Za-z ]{0,30}?)\s*:?\s*$/.exec(line);
  if (!m) return undefined;
  const name = m[1].trim().toLowerCase();
  return RECAP_HEADINGS.find((h) => h.toLowerCase() === name);
}

/** The text under one heading, up to the next known heading, trimmed. Empty when the heading is missing or has no text. */
export function extractSection(body: string, heading: (typeof RECAP_HEADINGS)[number]): string {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => headingOf(l) === heading);
  if (start < 0) return '';
  const rest: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (headingOf(l) !== undefined) break;
    rest.push(l);
  }
  return rest.join('\n').trim();
}

export interface Recap {
  session?: { title: string; number: number | null; id: string };
  recap: string;
  looseEnds: string;
  nextTime: string;
  /** True when none of the headings was found and `recap` holds the start of the note. */
  usedFallback: boolean;
  openQuests: string[];
  lastEncounter?: string;
}

export function buildRecap(campaign: Pick<DmCampaign, 'journal' | 'encounters'>): Recap {
  const session = latestSession(campaign.journal);
  const openQuests = sortNotes(
    campaign.journal.filter((n) => n.kind === 'quest' && n.status === 'open'),
    'quest',
  ).map((n) => n.title);
  const last = campaign.encounters.at(-1);
  const base = { openQuests, ...(last ? { lastEncounter: last.name } : {}) };
  if (!session) return { ...base, recap: '', looseEnds: '', nextTime: '', usedFallback: false };
  const info = { title: session.title, number: session.sessionNumber, id: session.id };
  const recap = extractSection(session.body, 'Recap');
  const looseEnds = extractSection(session.body, 'Loose ends');
  const nextTime = extractSection(session.body, 'Next time');
  const hasHeading = session.body.split('\n').some((l) => {
    const h = headingOf(l);
    return h === 'Recap' || h === 'Loose ends' || h === 'Next time';
  });
  if (!hasHeading) {
    const text = session.body.trim();
    const cut = text.length > FALLBACK_CHARS ? `${text.slice(0, FALLBACK_CHARS).trimEnd()}...` : text;
    return { ...base, session: info, recap: cut, looseEnds: '', nextTime: '', usedFallback: text !== '' };
  }
  return { ...base, session: info, recap, looseEnds, nextTime, usedFallback: false };
}

/** The recap as plain text to read out or paste: "Previously on <campaign>". */
export function buildRecapText(campaign: Pick<DmCampaign, 'name' | 'journal' | 'encounters'>): string {
  const r = buildRecap(campaign);
  const lines = [`Previously on ${campaign.name}`];
  if (r.session) lines.push(`${r.session.title}${r.session.number !== null ? ` (session ${r.session.number})` : ''}`);
  if (r.recap) lines.push('', 'Recap:', r.recap);
  if (r.looseEnds) lines.push('', 'Loose ends:', r.looseEnds);
  if (r.nextTime) lines.push('', 'Next time:', r.nextTime);
  if (r.openQuests.length > 0) lines.push('', `Open quests: ${r.openQuests.join(', ')}`);
  if (r.lastEncounter) lines.push(`Last encounter: ${r.lastEncounter}`);
  if (!r.session && r.openQuests.length === 0 && !r.lastEncounter) lines.push('', 'Nothing recorded yet.');
  return lines.join('\n');
}
