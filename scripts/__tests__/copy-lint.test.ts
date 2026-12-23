import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Copy lint (simplicity pass 2, item 23). Scans the player-facing source for words and names the app no longer uses,
 * for Title Case in headings, labels and buttons, and for strings that run over a length budget.
 *
 * It reads source text, not rendered DOM, so it only sees string literals and JSX text in `.ts` and `.tsx` files.
 * Comment lines are skipped. The allowlists below are short on purpose: add to them only for a rule term from the
 * books (Hit Points, Armor Class, ...), a feature or feat name, or a spot that is waiting on a named later item.
 */

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

/** Every non-test source file under src, as { rel: 'components/x.tsx', text }. */
function sourceFiles(): { rel: string; text: string }[] {
  const out: { rel: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        out.push({ rel: relative(SRC, full).split(sep).join('/'), text: readFileSync(full, 'utf8') });
      }
    }
  };
  walk(SRC);
  return out;
}

const FILES = sourceFiles();
/** The Dungeon Master side has its own copy pass; the data tables are book text. */
const isPlayerSide = (rel: string) =>
  !rel.startsWith('components/dm/') && !rel.startsWith('data/') && !/(^|\/)dm[-A-Za-z]*\.ts$/.test(rel);

const isCommentLine = (line: string) => {
  const t = line.trim();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('{/*');
};

/** Code lines with comment-only lines removed, as { rel, n, line }. */
function codeLines(files: { rel: string; text: string }[]) {
  const out: { rel: string; n: number; line: string }[] = [];
  for (const f of files) {
    f.text.split(/\r?\n/).forEach((line, i) => {
      if (!isCommentLine(line)) out.push({ rel: f.rel, n: i + 1, line });
    });
  }
  return out;
}

describe('banned names and jargon', () => {
  /**
   * [pattern, why, files that may still contain it].
   * Snooze stays on the Assistant item buttons until the Dismiss and Snooze menu (improvement 10) lands.
   */
  const BANNED: [RegExp, string, string[]][] = [
    [/Character Assistant/, 'old app and panel name: the panel is "To do"', []],
    [/D&(amp;)?D 5\.5e Character Assistant/, 'old app name: the app is "D&D Character Sheet"', []],
    [/D&(amp;)?D Assistant/, 'old short name', []],
    [/\(house rule\)/i, 'say "optional rule" or drop the suffix', []],
    [/not yet supported/i, 'do not talk about what the app does not do yet', []],
    [/\bSnooze\b/, 'player wording is "Remind me later"', ['components/assistant/SuggestionItem.tsx']],
    [/['"`>][^'"`<]*command palette/i, 'the visible name is "Search"', []],
    [/from Actions|Actions in the bar/, 'the control is called "Quick tools"', []],
    [/Advancement (page|log|Log)/, 'the page is "Level Up"; the log is "Level history"', []],
    [/Guided Wizard|Skip the Wizard|Roll a Random Character/, 'old Welcome button names', []],
    [/Action needed:/, 'the Level Up card is "To do (N)"', []],
  ];

  for (const [pattern, why, allowed] of BANNED) {
    it(`no ${pattern} (${why})`, () => {
      const hits = codeLines(FILES.filter((f) => isPlayerSide(f.rel) && !allowed.includes(f.rel)))
        .filter((l) => pattern.test(l.line))
        .map((l) => `${l.rel}:${l.n}: ${l.line.trim().slice(0, 120)}`);
      expect(hits).toEqual([]);
    });
  }

  it('the PWA names agree with the app name', () => {
    const manifest = JSON.parse(readFileSync(join(SRC, '..', 'public', 'manifest.json'), 'utf8')) as Record<string, string>;
    expect(manifest.name).toBe('D&D Character Sheet');
    expect(manifest.short_name).toBe('D&D Sheet');
    // Installed copies keep their identity: the start URL and the (absent) id must not change.
    expect(manifest.start_url).toBe('/DNDCharSheet/');
    expect(manifest.id).toBeUndefined();
    const index = readFileSync(join(SRC, '..', 'index.html'), 'utf8');
    expect(index).toContain('<title>D&D Character Sheet</title>');
    expect(index).not.toMatch(/Character Assistant/);
    expect(readFileSync(join(SRC, '..', 'public', 'offline.html'), 'utf8')).toContain('D&D Character Sheet');
  });
});

describe('sentence case in headings, labels and buttons', () => {
  /** Rule terms, feature and feat names, and proper names that keep their capitals (PHB 2024 and the other books). */
  const TERMS = [
    'Hit Points?( maximum)?', 'Temporary Hit Points', 'Temp HP', 'Hit Dic?e', 'Armor Class', 'Passive (Perception|Insight|Investigation)',
    'Proficiency Bonus', 'Heroic Inspiration', 'Long Rest', 'Short Rest', 'Bonus Actions?', 'Spell Save DC', 'Spell Attack( Bonus)?',
    'Weapon Mastery', 'Weapon Master', 'Fighting Style', 'Unarmed Strike', 'Savage Attacker', 'Exhaustion', 'D20 Test', 'Concentration',
    'Saving Throws?', 'Death Saving Throws?', 'Elemental Adept', 'Magical Discoveries', 'Mystic Arcanum', 'Pact of the Tome', 'Book of Shadows',
    'Bastion Defenders', 'Dungeon Master', 'Difficulty Class', 'Experience Points', 'Class Features', 'Class Choices', 'Ability Score Improvements?', 'Ability Scores?',
    'To do', 'Prepared tab', 'Expertise', 'Simple', 'Martial', 'Arcana', 'Perception', 'Insight', 'Investigation', 'Acrobatics',
    'Animal Handling', 'Athletics', 'Deception', 'History', 'Intimidation', 'Medicine', 'Nature', 'Performance', 'Persuasion',
    'Religion', 'Sleight of Hand', 'Stealth', 'Survival', 'Mounts and Other Animals', 'Spells Known', 'Quick tools', 'Level Up', 'Point Buy', 'Standard Array',
    'Faith / Deity', 'Versatile Origin', 'High Elf', 'Energy Mastery', 'Open Hand', 'Eldritch Invocations?', 'Wild Shape', 'Sneak Attack',
    'Second Wind', 'Action Surge', 'Rage', 'Channel Divinity', 'Lay on Hands', 'Divine Smite', 'Bardic Inspiration', 'Sorcery Points?',
    'Ki Points?', 'Dungeons? & Dragons?', 'Character Sheet', 'Player',
  ];
  const TERM_RE = new RegExp(`\\b(${TERMS.join('|')})\\b`, 'g');
  const SHORT_WORDS = new Set(['I', 'DM', 'HP', 'AC', 'XP', 'GP', 'SP', 'CP', 'EP', 'PP', 'DC', 'PHB', 'DMG']);

  /** True when, after the allowed terms are removed, two or more words start with a capital. */
  const looksTitleCased = (text: string) => {
    const rest = text.replace(TERM_RE, ' ').replace(/&amp;|&/g, ' ');
    const words = rest.split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z'-]*$/.test(w));
    if (words.length < 2) return false;
    const caps = words.slice(1).filter((w) => /^[A-Z][a-z]/.test(w) && !SHORT_WORDS.has(w));
    return caps.length >= 1;
  };

  // title on a native element (p, span, button) is a hover tooltip, not a heading; only these components take a heading title.
  const ATTRIBUTE = /(?:<(?:SectionHeader|CollapsibleSection|Card)\b[^<>]*?\btitle|\b(?:label|aria-label|placeholder))="([^"{}]+)"/g;
  const TAG_TEXT = /<(button|h[1-6]|summary|legend|Button)\b[^>]*>\s*([^<>{}\n]+?)\s*<\//g;

  function titleCased() {
    const hits: string[] = [];
    for (const f of FILES) {
      if (!f.rel.endsWith('.tsx') || !isPlayerSide(f.rel)) continue;
      const text = f.text
        .split(/\r?\n/)
        .map((line) => (isCommentLine(line) ? '' : line))
        .join('\n');
      for (const re of [ATTRIBUTE, TAG_TEXT]) {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(text))) {
          const value = (m[2] ?? m[1] ?? '').trim();
          if (looksTitleCased(value)) hits.push(`${f.rel}: ${value}`);
        }
      }
    }
    return hits;
  }

  it('has no Title Case headings, labels or buttons on the player side', () => {
    expect(titleCased()).toEqual([]);
  });

  it('knows the shape of the check (self test)', () => {
    expect(looksTitleCased('Add Weapon')).toBe(true);
    expect(looksTitleCased('Add weapon')).toBe(false);
    expect(looksTitleCased('Hit Points after Long Rest')).toBe(false);
    expect(looksTitleCased('Prepared Spells')).toBe(true);
    expect(looksTitleCased('Armor and shields')).toBe(false);
  });
});

describe('length budgets', () => {
  /** A label names one thing. */
  const LABEL_MAX = 44;
  /** A heading or button is a phrase, not a sentence. */
  const TITLE_MAX = 48;
  /**
   * Hints are one sentence. The Settings rule hints (up to 463 characters) wait for improvements 6 and 7, which move their
   * book citations behind a Source line; they are the only long ones allowed.
   */
  const HINT_MAX = 220;
  const LONG_HINTS_ALLOWED = ['components/pages/SettingsPage.tsx'];

  function lengths(attribute: string, max: number, allowedFiles: string[] = []) {
    // title on a native element is a hover tooltip; the budget is for headings (SectionHeader, CollapsibleSection, Card).
    const re = new RegExp(attribute === 'title' ? `<(?:SectionHeader|CollapsibleSection|Card)\\b[^<>]*?\\btitle="([^"{}]+)"` : `\\b${attribute}="([^"{}]+)"`, 'g');
    const hits: string[] = [];
    for (const f of FILES) {
      if (!f.rel.endsWith('.tsx') || !isPlayerSide(f.rel) || allowedFiles.includes(f.rel)) continue;
      const text = f.text
        .split(/\r?\n/)
        .map((line) => (isCommentLine(line) ? '' : line))
        .join('\n');
      let m: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        const value = (m[1] ?? '').trim();
        if (value.length > max) hits.push(`${f.rel}: ${attribute} (${value.length}): ${value.slice(0, 80)}`);
      }
    }
    return hits;
  }

  it(`keeps label="..." at ${LABEL_MAX} characters or fewer`, () => {
    expect(lengths('label', LABEL_MAX)).toEqual([]);
  });

  it(`keeps title="..." at ${TITLE_MAX} characters or fewer`, () => {
    expect(lengths('title', TITLE_MAX)).toEqual([]);
  });

  it(`keeps hint="..." at ${HINT_MAX} characters or fewer`, () => {
    expect(lengths('hint', HINT_MAX, LONG_HINTS_ALLOWED)).toEqual([]);
  });
});
