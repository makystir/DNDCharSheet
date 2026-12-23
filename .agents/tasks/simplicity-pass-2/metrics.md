# Simplicity pass 2 metrics

## Before

Commit: aa1f4d39f9b4e0b6efcee36f7f7d5a29d38f36e9 (main, clean tree)

Command (from d:\Git\DNDCharSheet):

    node scripts/ui-metrics.mjs --out .agents/tasks/simplicity-pass-2/ui-metrics-before.md --label BEFORE

Full output: `ui-metrics-before.md` in this folder.

| Metric | Before | Source |
|---|---|---|
| '(house rule)' strings in non-test src (.ts/.tsx) | 22 | ad hoc count: Select-String '\(house rule\)' over src, excluding __tests__ and *.test.* |
| Controls per page (static `input/select/textarea/button`) | Settings: 14 total (6 inputs/selects, 8 buttons) across SettingsPage, DataBackupCard, InstallPromptControl | ui-metrics.mjs section 4 |
| Cards/SectionHeaders per page (incl. sub-components) | e.g. Character 17 Cards / 15 SectionHeaders / 3 folds; Settings 5 / 2 / 1 | ui-metrics.mjs section 1 |
| Longest hint length | NOT MEASURED | scripts/ui-metrics.mjs has no hint metric and no definition of "hint" exists in it |
| Label length budget violations | NOT MEASURED | scripts/ui-metrics.mjs has no label budget; none found in src |

Gaps: ui-metrics.mjs only counts Cards, SectionHeaders, folds, nav items, quick-menu rows, Settings controls, button CSS classes and term counts. Per-page controls exist only for Settings. Hint length and label budget need a definition (which prop or element is a "hint", what the budget is) and a script change, which was out of scope for this step (no repo edits).

## After
Commit: HEAD of main after group 4b (82db9c0) plus the final docs commit. Command (from d:\Git\DNDCharSheet):
    node scripts/ui-metrics.mjs --out .agents/tasks/simplicity-pass-2/ui-metrics-after.md --label AFTER
Full output: `ui-metrics-after.md` in this folder.
| Metric | Before | After | How measured |
|---|---|---|---|
| '(house rule)' strings the player can see | 22 in src (.ts/.tsx, non-test), most in UI text | 0. The 9 matches left in src are all code comments in logic files and creation components (OriginFeatChoices.tsx:68, SkillsStep.tsx:39, multiclass-picks.ts x4, origin-feats.ts:125, proficiency-granted.ts:630, starting-choices.ts:219). Target met for UI strings; the comments were left because they name the rule in code. | Select-String '\(house rule\)' over src .ts/.tsx excluding __tests__ and *.test.* (9 hits, all comments) |
| Longest hint length | Settings hints 220 to 463 characters (report.md LG-1); no script metric | 104 characters (20 `hint="..."` strings in src .tsx). Budget 120 is enforced by scripts/__tests__/copy-lint.test.ts. | regex over `hint="..."` in non-test .tsx |
| Label length budget violations (label= over 44) | not measured | 0 (614 `label="..."` strings, longest 43). Title budget 48 and hint budget 120 also enforced with 0 violations by copy-lint.test.ts. | regex plus copy-lint.test.ts in the full suite |
| Controls per page, Settings | 14 (6 inputs/selects, 8 buttons) | 16 (6 inputs/selects, 10 buttons). Two more buttons (the script counts source tags, not what they do; the Settings page gained a welcome-tips control and the Start here entry). | ui-metrics.mjs section 4 |
| Cards / SectionHeaders / folds, Combat | 13 Cards / 12 SectionHeaders / 1 fold | 13 / 11 / 1 | ui-metrics.mjs section 1 |
| Cards / SectionHeaders / folds, Level Up | 13 / 12 / 2 | 12 / 11 / 2 (DM code card removed) | ui-metrics.mjs section 1 |
| Character, Inventory, Spells, Companions, Settings | 17/15/3, 6/7/0, 20/8/10, 2/2/0, 5/2/1 | unchanged by the script; Spells gained a collapsed Spell slots fold and chips that the static count does not see | ui-metrics.mjs section 1 |
Gaps: the script counts controls per page only for Settings. Controls for the other pages are not measured. The Settings control count rose by 2 with the added Help controls (intended).
