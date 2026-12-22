// Counts the app-declutter metrics that can be measured from source (no browser).
// Usage: node scripts/ui-metrics.mjs [--out <file.md>] [--label BEFORE|AFTER]
// Re-run after each group; compare with .agents/tasks/app-organization/metrics-before.md.
// All counts are static: a control or card inside a condition is counted once, whether or not it renders.
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const outFile = argValue('--out');
const label = argValue('--label') ?? 'SNAPSHOT';

const read = (p) => readFileSync(p, 'utf8');
const rel = (p) => relative(root, p).split(sep).join('/');

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === '__tests__' || name === 'node_modules') continue;
      walk(p, acc);
    } else acc.push(p);
  }
  return acc;
}

const allFiles = walk(src);
const isSource = (p) => /\.(tsx?|css)$/.test(p) && !/\.test\.tsx?$/.test(p);

// ---- import closure (local imports only, shared/ primitives excluded) ----
function resolveImport(from, spec) {
  if (!spec.startsWith('.')) return undefined;
  const base = resolve(dirname(from), spec);
  for (const c of [base + '.tsx', base + '.ts', join(base, 'index.tsx'), join(base, 'index.ts')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return undefined;
}
function closure(entry) {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    if (!f.endsWith('.tsx')) continue; // only follow component files
    const text = read(f);
    for (const m of text.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
      const target = resolveImport(f, m[1]);
      if (!target) continue;
      const r = rel(target);
      if (r.startsWith('src/components/shared/') || r.startsWith('src/components/shell/')) continue;
      stack.push(target);
    }
  }
  return [...seen].filter((f) => f.endsWith('.tsx'));
}
const count = (text, re) => (text.match(re) ?? []).length;
const sum = (files, re) => files.reduce((n, f) => n + count(read(f), re), 0);

const CARD = /<Card\b/g;
const HEADER = /<SectionHeader\b/g;
const COLLAPSE = /<CollapsibleSection\b/g;
const CONTROL = /<(input|select|textarea|button)\b/g;

// ---- 1. Card / SectionHeader per page ----
const PLAYER_PAGES = [
  ['Character', 'src/components/pages/CharacterPage.tsx'],
  ['Combat', 'src/components/pages/CombatPage.tsx'],
  ['Inventory', 'src/components/pages/InventoryPage.tsx'],
  ['Spells', 'src/components/pages/SpellsPage.tsx'],
  ['Level Up (advancement)', 'src/components/pages/AdvancementPage.tsx'],
  ['Companions', 'src/components/pages/CompanionsPage.tsx'],
  ['Settings', 'src/components/pages/SettingsPage.tsx'],
];
const DM_PAGE_FILES = {
  campaign: 'CampaignPage', play: 'PlayPage', party: 'PartyPage', encounter: 'EncounterPage', library: 'LibraryPage',
  journal: 'JournalPage', generators: 'GeneratorsPage', treasure: 'TreasurePage', xp: 'XpPage', prices: 'PricesPage',
  reference: 'ReferencePage', bastion: 'BastionPage', settings: 'DmSettingsPage',
};
const dmFile = (name) => allFiles.find((f) => f.endsWith(sep + name + '.tsx') && f.includes(join('components', 'dm')));
const dmPages = Object.entries(DM_PAGE_FILES)
  .map(([id, file]) => [`DM ${id}`, dmFile(file) ? rel(dmFile(file)) : undefined])
  .filter(([, f]) => f);
const pageRows = [...PLAYER_PAGES, ...dmPages].map(([name, file]) => {
  const abs = join(root, file);
  const own = read(abs);
  const files = closure(abs);
  return {
    name,
    file,
    ownCards: count(own, CARD),
    ownHeaders: count(own, HEADER),
    cards: sum(files, CARD),
    headers: sum(files, HEADER),
    folds: sum(files, COLLAPSE),
    modules: files.length,
  };
});

// ---- 2. Nav items per mode ----
const navText = read(join(src, 'components/layout/navItems.ts'));
const navBlock = navText.slice(navText.indexOf('export const NAV_ITEMS'), navText.indexOf('export function visibleNavItems'));
const navEntries = navBlock.split(/\n\s*\{\s*(?=id: '|id:)/).slice(1);
const navAll = [...navBlock.matchAll(/id: '([a-z]+)'/g)].map((m) => m[1]);
const navConditional = navAll.filter((id) => {
  const i = navBlock.indexOf(`id: '${id}'`);
  const next = navAll.indexOf(id) + 1 < navAll.length ? navBlock.indexOf(`id: '${navAll[navAll.indexOf(id) + 1]}'`) : navBlock.length;
  return /predicate:/.test(navBlock.slice(i, next));
});
const navShortcuts = [...navBlock.matchAll(/id: '([a-z]+)'[\s\S]*?shortcut: '([^']+)'/g)].map((m) => `${m[1]}=${m[2]}`);
void navEntries;
const dmInfo = read(join(src, 'logic/dm-mode.ts'));
const dmNav = [...dmInfo.matchAll(/\{ id: '([a-z]+)', label: '([^']+)', shortcut: '([^']+)' \}/g)].map((m) => ({ id: m[1], label: m[2], key: m[3] }));
const dmGated = [...dmInfo.matchAll(/DM_RULE_GATED_PAGES[^=]*=\s*\{([^}]*)\}/g)].flatMap((m) => [...m[1].matchAll(/([a-z]+):/g)].map((x) => x[1]));
const dmShell = read(dmFile('DmShell'));
const dmGroupHeadings = count(dmShell, /role="group"|<h[2-6][^>]*>(Prep|Run|Look up|Manage)/g);

// ---- 3. Quick actions menu (the dice-icon Menu / Quick tools) ----
const sheetText = read(join(src, 'components/shell/ActionSheet.tsx'));
const sheetTitle = (sheetText.match(/<SheetDialog title="([^"]+)"/) ?? [])[1] ?? '?';
// Top-level rows are the ones before the nested More list. The first row has a with-character and a no-character variant (one row), so subtract 1. The ActionSheet test asserts the same five.
const sheetTop = sheetText.includes('id="action-sheet-more"') ? sheetText.slice(0, sheetText.indexOf('id="action-sheet-more"')) : sheetText;
const menuRows = sheetTop === sheetText ? count(sheetText, /className=\{styles\.action\}/g) : count(sheetTop, /className=\{styles\.action\}/g) - 1;
const menuTop = [...sheetText.matchAll(/<span className=\{styles\.actionText\}>\s*\n?\s*([A-Za-z][^<\n{(]*?)\s*(?:\n|<|\(|\{)/g)].map((m) => m[1].trim()).filter(Boolean);

// ---- 4. Settings controls ----
const settingsFiles = [
  join(root, 'src/components/pages/SettingsPage.tsx'),
  join(root, 'src/components/settings/DataBackupCard.tsx'),
  join(root, 'src/components/shared/InstallPromptControl.tsx'),
].filter((f) => existsSync(f));
const settingsRows = settingsFiles.map((f) => ({
  file: rel(f),
  controls: count(read(f), CONTROL),
  inputs: count(read(f), /<(input|select|textarea)\b/g),
  buttons: count(read(f), /<button\b/g),
  headers: count(read(f), HEADER),
}));
const settingsPageText = read(settingsFiles[0]);
const settingsHeaderTitles = [...settingsPageText.matchAll(/<SectionHeader[^>]*title="([^"]+)"/g)].map((m) => m[1]);

// ---- 5. Distinct button class definitions in CSS modules ----
const cssFiles = allFiles.filter((f) => f.endsWith('.module.css') || f.endsWith('.css'));
const BTN_CLASS = /\.((?:btn|button|primaryBtn|secondaryBtn|dangerBtn)[A-Za-z0-9_]*|[A-Za-z0-9_]*(?:Btn|Button))\s*[{,:.\s]/g;
const btnByFile = [];
const btnNames = new Set();
for (const f of cssFiles) {
  const names = new Set([...read(f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(BTN_CLASS)].map((m) => m[1]));
  if (names.size) {
    btnByFile.push({ file: rel(f), names: [...names].sort() });
    names.forEach((n) => btnNames.add(n));
  }
}
const sharedButton = existsSync(join(src, 'components/shared/Button.tsx'));

// ---- 6. Echo list (from the audit) and term counts ----
const clutterPath = join(root, '.agents/tasks/app-organization/clutter.md');
const echoes = existsSync(clutterPath)
  ? [...read(clutterPath).matchAll(/^\| (E\d+) \| ([^|]+) \| ([^|]+) \|/gm)].map((m) => ({ id: m[1], what: m[2].trim(), where: m[3].trim() }))
  : [];
const nonTestSrc = allFiles.filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && !f.includes(`${sep}test-utils${sep}`));
const termCount = (re) => nonTestSrc.reduce((n, f) => n + count(read(f), re), 0);
const terms = [
  ['"Finish setting up"', /Finish setting up/g],
  ['"Choices pending"', /Choices pending/g],
  ['"Class Choices"', /Class Choices/g],
  ['"Finish your character"', /Finish your character/g],
  ['"Still open"', /Still open/g],
  ['"owed" (any case)', /\bowed?\b/gi],
  ['"To do" (chosen term, after Group 1)', /\bTo do\b/g],
  ['"Quick tools"', /Quick tools/g],
  ['"Redeem" (UI text and code)', /Redeem/g],
  ['Redeem-a-code component uses', /<RedeemCode\w*\b|<ItemCodeRedeem\w*\b|<Redeem\w*\b/g],
  ['"Data & Backup"', /Data & Backup|Data &amp; Backup/g],
  ['"Add a companion"', /Add a companion/g],
];
const OnboardingFiles = ['Your sheet is ready', 'Welcome to the DM side'].map((s) => [s, termCount(new RegExp(s, 'g'))]);

// ---- render ----
const lines = [];
const out = (s = '') => lines.push(s);
out(`# UI metrics: ${label}`);
out();
out(`Generated by \`node scripts/ui-metrics.mjs\` from the source tree (no browser). Static counts: conditional or collapsed content is counted once.`);
out(`Branch commit: ${process.env.UI_METRICS_COMMIT ?? '(see git log)'}`);
out();
out('## 1. Card and SectionHeader per page');
out();
out('"Own" = in the page file. "With sub-components" = the page file plus every local component it imports (transitively; `shared/` and `shell/` primitives excluded). Folds = `CollapsibleSection` uses (collapsed or not).');
out();
out('| Page | Own Card | Own SectionHeader | Card (with sub-components) | SectionHeader (with sub-components) | CollapsibleSection | Modules |');
out('|---|---:|---:|---:|---:|---:|---:|');
for (const r of pageRows) out(`| ${r.name} | ${r.ownCards} | ${r.ownHeaders} | ${r.cards} | ${r.headers} | ${r.folds} | ${r.modules} |`);
out();
out('## 2. Navigation items per mode');
out();
out(`- Player nav items defined: ${navAll.length} (${navAll.join(', ')}).`);
out(`- Always shown: ${navAll.length - navConditional.length}; conditional (predicate): ${navConditional.length} (${navConditional.join(', ') || 'none'}).`);
out(`- Player shortcuts: ${navShortcuts.join(', ')}.`);
out(`- DM nav items defined: ${dmNav.length} (${dmNav.map((n) => `${n.label} [${n.key}]`).join(', ')}).`);
out(`- DM rule-gated: ${dmGated.length ? dmGated.join(', ') : 'none'}; shown always: ${dmNav.length - dmGated.length}.`);
out(`- DM nav group headings in DmShell: ${dmGroupHeadings}.`);
out();
out(`## 3. Quick actions menu ("${sheetTitle}")`);
out();
out(`- Dialog title: "${sheetTitle}".`);
out(`- Top-level rows (\`styles.action\`): ${menuRows}.`);
out(`- Row labels: ${menuTop.join('; ') || '(none parsed)'}.`);
out();
out('## 4. Settings controls');
out();
out('Static controls (`input`, `select`, `textarea`, `button`) in the Settings page and the components it renders. No section is folded on the first screen, so every control counts as first-screen.');
out();
out('| File | Controls | Inputs/selects | Buttons | SectionHeaders |');
out('|---|---:|---:|---:|---:|');
for (const r of settingsRows) out(`| ${r.file} | ${r.controls} | ${r.inputs} | ${r.buttons} | ${r.headers} |`);
out(`| **Total** | **${settingsRows.reduce((n, r) => n + r.controls, 0)}** | ${settingsRows.reduce((n, r) => n + r.inputs, 0)} | ${settingsRows.reduce((n, r) => n + r.buttons, 0)} | ${settingsRows.reduce((n, r) => n + r.headers, 0)} |`);
out();
out(`Settings page headings in order: ${settingsHeaderTitles.join(' > ') || '(none)'} (plus the Data & Backup card).`);
out();
out('## 5. Distinct button class definitions (CSS)');
out();
out(`- Shared \`Button\` component present: ${sharedButton ? 'yes' : 'no'}.`);
out(`- CSS files defining their own button-like class: ${btnByFile.length}.`);
out(`- Distinct button-like class names: ${btnNames.size}.`);
out();
out('| CSS file | Button-like classes |');
out('|---|---|');
for (const r of btnByFile) out(`| ${r.file} | ${r.names.join(', ')} |`);
out();
out('## 6. Echo list (audit E1-E14)');
out();
out(`Count: ${echoes.length}. Source: \`.agents/tasks/app-organization/clutter.md\`. The list is the audit's judgement; the term counts below are measured.`);
out();
out('| Id | Echo | Where it repeats |');
out('|---|---|---|');
for (const e of echoes) out(`| ${e.id} | ${e.what.replace(/\|/g, '/')} | ${e.where.replace(/\|/g, '/')} |`);
out();
out('### Term and entry-point counts (non-test source occurrences)');
out();
out('| Term | Occurrences |');
out('|---|---:|');
for (const [name, re] of terms) out(`| ${name} | ${termCount(re)} |`);
for (const [name, n] of OnboardingFiles) out(`| "${name}" | ${n} |`);
out();
out('## 7. Not countable from source (hand-measured)');
out();
out('Permanent chrome height and persistent layers on a phone, nav items visible without a swipe, taps per journey, time to find, owed prompts on first landing. See `hand-check.md` when it exists and report.md section 10.3.');
out();
const text = lines.join('\n');
if (outFile) {
  const p = resolve(root, outFile);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text + '\n', 'utf8');
  console.log(`Wrote ${rel(p)}`);
} else {
  console.log(text);
}
