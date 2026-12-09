
## Group 1: config wins (O1, O2, O7, O12, O17, worker cap, steering note; O8 deferred)

Idle machine, one vitest process at a time, 496 files / 9,931 tests, all passing every run.
Report estimate after O1+O2+O7+O12: about 60 s (baseline 87.8 s).

| Run | Duration | Phases |
|---|---|---|
| maxWorkers 12, run 1 | 66.56 s | tests 37%, env 36%, import 10%, setup 9%, transform 7% |
| maxWorkers 12, run 2 | 63.76 s | tests 39%, env 37% |
| maxWorkers 12, run 3 | 63.68 s | tests 39%, env 37% |
| maxWorkers 19 (default), run 1 | 57.61 s | tests 40%, env 39% |
| maxWorkers 19 (default), run 2 | 57.74 s | tests 40%, env 39% |
| maxWorkers 16, run 1 | 73.07 s | env 42%, tests 36% |
| maxWorkers 16, run 2 | 59.94 s | tests 40%, env 38% |
| default, final config | **61.44 s** | tests 37%, env 37%, setup 9%, import 9%, transform 8% |

- Result: 87.8 s to about 58-61 s, matching the report's estimate (about 60 s).
- Worker cap decision: cap 12 was about 10% slower than the default (63.7-66.6 s vs 57.6 s) and cap 16 was noisy (60 and 73 s), so no cap is kept (brief: keep only if not slower). Revisit if timeouts reappear under load.
- Node project (isolate: false): 272 files in 5.2-5.5 s with `--sequence.shuffle`, run twice, all pass. `npm run test:logic` runs it.
- 14 DOM-using files in node-owned folders carry `// @vitest-environment jsdom`. They run inside the node project (isolate: false) and passed in both shuffled runs.
- O7: global afterEach (localStorage, sessionStorage, body style) in src/test-setup.ts plus restoreMocks, unstubGlobals, unstubEnvs. No test needed changes.
- O17: `.ts` extensions in vite.config.ts and vite-plugin-sw-precache.ts; the Vite config warning no longer appears; typecheck passes.
- Typecheck exit 0; eslint exit 0 (1 pre-existing react-refresh warning in MonsterFilterBar.tsx).
- O8 recorded in FUTURE-FUNCTIONALITY.md as the next step with its risk.

## Group 2 (O10 CI, O11 coverage, O16 lint script)

- Full run (idle, plain `vitest run`): 496 files, 9931 tests passed, Duration 60.66 s (group 1 end was in the same range). Coverage run (`npm run test:coverage`, v8 instrumentation): 75.5 s, 9931 passed.
- O10: `npm test` added to .github/workflows/pages.yml between typecheck and build, so a failing test blocks deploy. Node: vitest 5.0.5 requires node ^22.12 || ^24 (vite 8: ^20.19 || >=22.12), so Node 20 cannot run the suite. CI stays on 22, .nvmrc changed 20 -> 22 and package.json engines ">=20" -> ">=22.12" to match.
- O11: `@vitest/coverage-v8@^5.0.5` (installed vitest 5.0.5), script `test:coverage`, reporters text-summary/json-summary/lcov, `coverage/` added to .gitignore. No thresholds.
- O16: `lint` script (`eslint src`). Plugins tried: `eslint-plugin-testing-library` (flat/react) and `@vitest/eslint-plugin` (recommended) scoped to test files produced 1131 errors (375 vitest/no-conditional-expect, 305 vitest/valid-expect, 216 testing-library/no-node-access, 90 no-manual-cleanup, 55 render-result-naming-convention, 34 valid-title, 32 no-unnecessary-act, 10 no-container). That is a flood, so both were removed again; follow-up: adopt rule by rule with the noisy ones off.
- Typecheck exit 0; `npm run lint` exit 0 (1 pre-existing react-refresh warning).

### Coverage baseline (total: statements 90.53%, branches 83.59%, functions 88.80%, lines 92.78%)

| Folder | Files | Lines % | Branches % | Functions % |
|---|---|---|---|---|
| scripts | 3 | 86.7 | 72.1 | 98.0 |
| src | 3 | 48.7 | 53.2 | 33.6 |
| src/components | 436 | 88.9 | 79.7 | 82.9 |
| src/config | 1 | 100.0 | 83.3 | 100.0 |
| src/data | 78 | 99.7 | 91.6 | 98.5 |
| src/hooks | 30 | 92.4 | 74.1 | 94.0 |
| src/logic | 239 | 97.6 | 88.3 | 97.3 |
| src/storage | 21 | 87.9 | 74.2 | 80.8 |
| src/types | 1 | 100.0 | - | - |

Files under 60% lines (>10 lines): src/App.tsx 59, src/sw-register.ts 0, command-palette/DetailView 50, companions/NpcMemberCard 54, dm/BastionCard 59, dm/BastionTurn 59, dm/LoyaltyCard 53, dm/ReferenceParts 44, dm/RenownPanel 52, pages/PropertiesCard 51, pages/useXpAward 50, shared/ConsumablesPanel 45, shared/ShortcutsHelp 45, logic/portrait.ts 48. Folder `src` row is the three top-level files (App.tsx, main.tsx, sw-register.ts).
## Group 3 (O4 previewOnce, O3 spells split, O5 wizard driver)
- Full run (idle, plain `vitest run`): 500 files, 9933 tests passed, Duration 60.91 s (JSON-reporter rerun: 9933 passed, 56.6 s wall from first file start to last end). Group 2 was 60.66 s, so no measurable change. The report estimated 45 to 50 s after O3 and O4; not reached.
- Why: the run is bound by total CPU across workers, not by one critical file. The old 14.3 s spells file is now four files (casters-a, casters-b, review, and a 17.5 s remainder holding the three Warlock tests); the slowest files are now CreationWizard.spells 17.5 s, CreationWizard 15.2 s, reorder 12.1 s, and non-wizard files (Navigation.routing 11.4 s, PricesPage 11.1 s, CharacterPage 11.1 s). Splitting shortened the longest single file only slightly; the tail needs O6 (smaller page tests).
- O4: CreationWizard.tsx now declares `previewOnce` before `openItems` and uses it for every render-time `buildCharacter()` (openItems, pruneExpertise, cantrip cap, tool-holding check, Equipment/Features/Spells/Review steps). `buildCharacter()` stays only in its definition and in the Finish handler. No state is mutated: it reads wizard state (constant within a render) and builds fresh objects with createCharacter. New test CreationWizard.preview.test.tsx: build count per step change is at most 2, and finishing straight vs. after a Back/Next detour gives an identical character (ids and timestamps normalised).
- O3: CreationWizard.spells.test.tsx split into spells, spells-casters-a, spells-casters-b (caster list halves) and spells-review; all 17 original tests kept (the two `it.each` now spread over the halves).
- O5: src/test-utils/wizard-driver.tsx (next, pressNext, goTo, toSkills, toAfterAbilities, pickAll, assignStandardScores, group, checkedCount, setCompleteFeaturePicks). `pickAll` and `pickClassSkills` use one `querySelector` for open checkboxes instead of role queries. Migrated on touch: the spells files use the driver; batch2, batch3, flow and reorder use its `goTo`. Other files keep their local `next` for now.
- Typecheck exit 0; `npm run lint` exit 0 (1 pre-existing warning).

## Group 4 (O6 smaller page tests, O13 shared helpers)
- Full run (idle, plain vitest run): 500 files, 9935 tests passed, Duration 58.37 s (group 3: 60.91 s; report estimate after O5 and O6: 40 to 45 s, not reached; the run is CPU-bound across workers, so O6 on two files saves a few seconds).
- O13: src/test-utils/render-helpers.tsx with makeCharacter(overrides), renderWithProviders and CharacterHarness. Migrated on touch: HitPoints.test.tsx.
- O6: HitPoints.test.tsx renders HitPointsCard instead of CombatPage (the 6 tests reading badges owned by other cards render the full page via a full flag, plus one new shell-level test). PricesPage.test.tsx renders PricesPage directly; 3 tests keep the DmShell (nav, 9 key, one new shell integration test). Tests before 48 + 22, after 49 + 23: nothing removed, every assertion kept in place.
- Typecheck exit 0; npm run lint 0 errors (1 pre-existing warning).


## Group 5 (O14 stderr noise, O15 untested modules)
- Full run (idle, plain vitest run): 502 files, 9955 tests passed, Duration 62.23 s (group 4: 58.37 s; within run-to-run noise of 58-62 s, no speed goal for this group). Coverage run: 75.2 s, 9955 passed.
- O14: the only stderr noise in a full run was jsdom's "Not implemented: navigation to another Document", caused by two tests that clicked a real download anchor (DataBackupCard "Download full backup", DmShellConveniences "Back up now" export). Both now spy on HTMLAnchorElement.prototype.click and assert it was called once. A full run now prints nothing on stderr. No act() warnings appear in the run.
- O15: new tests for src/storage/local-storage.ts (7 tests, was untested directly), src/sw-register.ts (6 tests, was 0%), and downscaleImage in src/logic/portrait.ts (7 tests, was 48%).
- Typecheck exit 0; npm run lint 0 errors (1 pre-existing warning).
### Coverage after group 5 (total: statements 90.73%, branches 83.71%, functions 89.01%, lines 93.00%; before: 90.53 / 83.59 / 88.80 / 92.78)
| Folder | Files | Lines % | Branches % | Functions % |
|---|---|---|---|---|
| scripts | 3 | 86.7 | 72.1 | 98.0 |
| src (App, main, sw-register) | 3 | 58.9 | 57.4 | 44.0 |
| src/components/assistant | 12 | 92.3 | 83.3 | 88.5 |
| src/components/combat | 55 | 96.4 | 83.3 | 92.2 |
| src/components/command-palette | 16 | 90.7 | 78.2 | 92.2 |
| src/components/companions | 25 | 81.8 | 70.8 | 69.9 |
| src/components/creation | 22 | 92.0 | 81.6 | 89.2 |
| src/components/dm | 67 | 84.8 | 80.4 | 77.5 |
| src/components/layout | 10 | 87.8 | 71.5 | 85.4 |
| src/components/pages (+ advancement, character, spells) | 77 | 87.1 / 90.8 / 96.8 / 93.4 | 79.2 / 82.0 / 89.5 / 81.6 | 78.2 / 82.1 / 94.7 / 96.4 |
| src/components/settings | 4 | 86.2 | 70.2 | 96.7 |
| src/components/shared | 127 | 88.9 | 77.2 | 85.4 |
| src/components/shell | 10 | 93.8 | 89.9 | 94.9 |
| src/data (+ subfolders) | 69 | 99.6 | 90.2 | 98.2 |
| src/hooks | 30 | 92.4 | 74.1 | 94.0 |
| src/logic (+ assistant) | 205 | 97.7 | 88.4 | 97.3 |
| src/storage | 21 | 88.6 | 74.4 | 82.4 |
| src/test-utils | 2 | 97.9 | 100.0 | 94.4 |
- src/storage lines 87.9 to 88.6, src (top-level) lines 48.7 to 58.9. Next candidates by the baseline: command-palette/DetailView, dm/ReferenceParts, shared/ConsumablesPanel, shared/ShortcutsHelp, pages/useXpAward.
## Final step: full run
- Idle full run (plain vitest run, background job, one process): 502 files, 9955 tests passed, Duration 58.58 s (env 39%, tests 39%, setup 9%, import 9%, transform 3%). Baseline 87.8 s, so -29.2 s (-33%). Report estimate was 40 to 45 s; the gain came from group 1, later groups were CPU-bound. Outcome per opportunity is in report.md section 9.
- USER-GUIDE.md documents no developer commands; unchanged (BOM 239,187,191 intact).
