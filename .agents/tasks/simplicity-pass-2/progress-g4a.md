# Group 4, slice A: wizard folds and the Help page (progress-g4a)
Items 8, 9, 19, 21 (Help part), 24, 25, 26, 29, 33. Item 31 (Quick build) is not in this slice.
## Decisions
- Help is a sheet, not a route: `HelpDialog` ("Start here", `components/shell/HelpDialog.tsx`, content in `logic/help-topics.ts`). It has to open from the Welcome screen, where no page or character exists, so a route would not reach it. No hash route was added, so saved data, share links and old hashes are unchanged.
- Ways in: Settings > Appearance row "Help" > Start here; Search action "Open help"; Quick tools > More > Start here (last row); Welcome screen "New here? Start here".
- Full guide: linked at https://github.com/makystir/DNDCharSheet/blob/main/USER-GUIDE.md (opens in a new tab, needs a connection). Not published on Pages: a raw .md is downloaded by browsers on GitHub Pages and rendering it needs a markdown build step, which is not cheap. The three "Advancement page" mentions in USER-GUIDE.md now say "Level Up page".
- "Show the welcome tips again" in Help reuses `resetOrientationTips` (the same logic as the Settings row) and the same shell callback, so the Character page shows the Sheet ready card at once.
- Item 21: `help-content.ts` already holds only the two entries that are used (command-palette, companions-tab), so there was nothing stale left in the app. A test asserts the old key is gone.
- Item 8 was already done in group 1 (the "Equipment options" fold, closed by default, merge-duplicates default unchanged). No change.
- Item 24 scope: one "Use suggestions" button on Background (+2/+1), Species (species folk languages up to the two allowed, the suggested species spell ability), Skills (suggested skills up to the picks still owed) and Abilities (standard array, or place rolls when you have rolled). It always says "Suggestions applied. Change any of them." in a status line. Class Features, Equipment and Spells have no deterministic suggestion in the logic, so no button (no invented recommendations).
- Item 33: Review keeps the heading line, At a glance (6 stats) and To do up front; ability scores, proficiencies, gear, details are in a closed "Full details" fold (each part keeps its Edit button).
- Footer (item 9): the "To continue" line and Back/Next share one sticky footer. On a phone it sits above the fixed bottom navigation bar. Next has aria-describedby on the line.
## Commits
- Help sheet (item 19). Ran typecheck, vitest on shell, command-palette, welcome and settings (22 files, 157 tests).
- Wizard cluster (items 9, 25, 24, 26, 29, 33). Ran typecheck, lint (0 errors), vitest src/components/creation (25 files, 205 tests).
## Gate
typecheck clean, lint 0 errors (2 existing warnings), build OK, one full suite: 558 files, 10772 tests, 0 failed, 0 timeouts. The string-lint test passes.
## Owner hand-check list
1. Welcome screen: "New here? Start here" opens the sheet; Escape and Close work; the five topics open and close; the first is open.
2. Settings > Appearance: Help row opens it. Quick tools > More: Start here is the last row. Search (Ctrl+K) "help" finds "Open help".
3. In Start here, "Show the welcome tips again" brings the tips card back on the Character page.
4. Wizard on a long step (Equipment) at 768 px height: Back, Next and the "To continue" line stay at the bottom. On a phone width they sit above the bottom nav bar, not behind it.
5. Each step shows a one-line purpose under its title.
6. Details: Name is first; "Optional details" is closed and holds gender, alignment, faith, age, appearance and story fields.
7. Skills: one status line ("Pick 2 more: 0 of 2 chosen. You can finish this later.") and one Use suggestions button; picked skills carry the Suggested tag.
8. Review: heading, six stats and To do first; "Full details" is closed.

## Review fix
CreationWizard.module.css: removed the duplicated .stepPurpose/.optionalDetails blocks and restored .genRow .fieldLabel { min-width: 6rem; }. Diff against before group 4a is additions only. typecheck clean, lint 0 errors, build OK, full suite 558 files, 10772 tests, 0 failed.
