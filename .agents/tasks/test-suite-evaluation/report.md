# Test suite evaluation (d:\Git\DNDCharSheet, main @ 1b0e33b)

Read-only. No source, config or package changes. All raw output is in this folder (see "Raw files").
Labels: **[M]** measured here, **[I]** inferred, **[R]** read from code/config.

## Summary

The suite is 496 files and 9,931 tests, all passing. On an otherwise idle machine (i7-12700KF, 12 cores / 20 threads, 32 GB) a full run takes **87.8 s** [M] (the brief quoted 327 s; my first run took 287 s with 11 timeouts, see below). Half of the tracked worker time (52%) is creating a jsdom environment for each of the 496 files, and **257 of those files (52%, 7,805 tests) pass unchanged in the node environment** [M]. The 19 wizard files (`src/components/creation/__tests__`) hold 1.9% of the tests but 37% of the test seconds (148 of 401 s), and `CreationWizard.spells.test.tsx` alone (37 s idle) sets the floor for the whole run. The timeouts are a load problem, not a hang: the slowest test in an idle run takes 2.0 s against the 15 s limit, but the same tests take 5 to 16x longer when the CPU is contended, which is what produced the 11 timeouts. The fixes that matter are (1) a node project for the pure files, (2) cutting the per-test cost of the wizard files and splitting the spells file, and (3) global cleanup so jsdom files can later share environments. Coverage is configured but cannot run (the v8 provider package is not installed), and CI never runs the tests.

## 1. Measured numbers

### Full runs (same 496 files, 9,931 tests)

| Run | Duration | Result | Phases (share of tracked worker time) | jsdom creation |
|---|---|---|---|---|
| A. default workers, first run (my file scans were running at the same time) | 287.3 s | **8 files / 11 tests failed, all "timed out in 15000ms"** | env 30%, tests 54%, setup 7%, import 5%, transform 3% | 496 x, 1,588.8 s |
| B. `--maxWorkers=6` (my reads overlapped) | 166.2 s | all pass | env 51%, tests 26%, setup 11%, import 9%, transform 2% | 474.8 s |
| C. `--maxWorkers=10` (one of my commands overlapped at the end) | 118.6 s | all pass | env 51%, tests 26%, setup 11%, import 9% | 560.9 s |
| D. `--maxWorkers=14` (idle) | 95.1 s | all pass | env 51%, tests 27%, setup 11%, import 9% | 626.3 s |
| **E. default workers, idle control** | **87.8 s** | all pass | env 52%, tests 26%, setup 11%, import 7%, transform 2%, worker 1% | 805.5 s (about 1.6 s per file) |
| F. `--no-isolate` (default workers) | 49.3 s | **104 files / 706 tests fail** | env 63%, tests 34% | n/a |

Honest reading: run E is the clean baseline. Runs A to C were disturbed by my own concurrent commands (and possibly other processes), so they say nothing reliable about `maxWorkers`; D vs E shows no gain from more or fewer workers when idle. The earlier 327 s figure in the brief and my 287 s run both look like the same effect: other CPU work during the run. I did not identify the other load source [open question 1].

Total tracked worker time in E is about 1,550 s (805.5 s is 52%). The default pool uses about 19 workers on this machine (20 threads), which is more than the 12 physical cores [I].

Memory (run A, `--logHeapUsage`) [M]: median 81 MB per file. Largest: PricesPage 742 MB, Navigation.routing 419, EncounterPage 313, WeaponsUi 302, SpellsPage 295, LibraryClusterE 289, CombatPage 286, LibraryPage 276, DmgGenerators 270, GroupC 266.

### Slowest files, idle run E (ms of test time; jsdom setup is not in these numbers)

| ms | tests | file |
|---|---|---|
| 37,465 | 32 | creation/CreationWizard.spells |
| 15,004 | 25 | creation/CreationWizard.test |
| 12,661 | 13 | creation/CreationWizard.reorder |
| 11,910 | 25 | layout/Navigation.routing |
| 11,391 | 48 | combat/HitPoints |
| 11,155 | 9 | creation/CreationWizard.equipment |
| 11,034 | 10 | creation/CreationWizard.gating |
| 10,982 | 22 | dm/PricesPage |
| 10,807 | 52 | pages/CharacterPage |
| 10,675 | 33 | dm/EncounterPage |
| 8,372 | 7 | creation/CreationWizard.proficiency-duplicates |
| 8,245 | 43 | combat/WeaponsUi |
| 8,076 | 9 | creation/CreationWizard.batch3 |
| 7,212 | 8 | creation/CreationWizard.flow |
| 7,169 | 8 | creation/CreationWizard.batch2 |
| 7,121 | 34 | pages/CombatPage |
| 6,712 | 23 | combat/ConcentrationUi |
| 6,286 | 10 | dm/LibraryPage |
| 6,283 | 10 | creation/CreationWizard.origin-feats |
| 5,636 | 32 | pages/SpellsPage |
| 5,558 | 11 | creation/CreationWizard.guidance |
| 4,152 | 13 | combat/ActiveConditions |
| 4,060 | 50 | pages/AdvancementPage |
| 3,979 | 7 | creation/CreationWizard.exhausted-picks |
| 3,888 | 17 | dm/EncounterStatBlock |
| 3,881 | 22 | dm/GroupC |
| 3,872 | 3 | creation/CreationWizard.deity |
| 3,740 | 28 | dm/DmgGenerators |
| 3,408 | 4 | creation/CreationWizard.rolling-house-rules |
| 3,382 | 4 | creation/CreationWizard.skill-duplicates |

21 files take over 5 s and 46 over 2 s. Everything else is tiny (median 15 ms for the 257 node-capable files, 407 ms for the rest). Test seconds by folder (E): creation 148 (188 tests), dm 84 (380), pages 64 (484), combat 40 (251), layout 20 (87), shared 14 (235), logic/__tests__ 13 (5,225 tests), companions 7. Full lists: `analysis-default2.txt` (run E). Run A's raw data is `full-run.json`.

### Slowest tests, idle run E

Max test 2,012 ms (`CreationWizard.flow` "needs a name only to Finish..."), then 1,986 (spells, Pact of the Tome Warlock), 1,971 (spells, bard), 1,959 (exhausted-picks Ranger case), 1,893 (deity), 1,881 (proficiency-duplicates), 1,839 (gating Bard instruments). All top-30 tests are wizard tests except Navigation.routing and PricesPage "shows 200 more rows". **Headroom to the 15 s limit is about 7x when idle.** Run A shows what happens at 5 to 16x contention: 87 tests took 8 s or more, 11 exceeded 15 s (spells x3: bard 17.4 s, wizard 17.0 s, barbarian 16.1 s; CreationWizard.test "removes a class skill pick..." 18.8 s; reorder x2; gating; equipment; exhausted-picks; proficiency-duplicates; flow).

### Alone vs under load [M]

| File | alone | idle full run (E) | loaded full run (A) | A / alone |
|---|---|---|---|---|
| CreationWizard.spells | 14.3 s | 37.5 s | 221.8 s | 15x |
| CreationWizard.test | 6.4 s | 15.0 s | 162.3 s | 25x |
| CreationWizard.reorder | 5.4 s | 12.7 s | 124.7 s | 23x |

Even an idle full run is 2.3 to 2.6x slower than alone, because 19 workers share 12 cores.

### Node vs jsdom on the pure folders [M]

`src/logic src/data src/storage src/styles` = 271 files, 7,989 tests:

| Mode | Duration | Result |
|---|---|---|
| jsdom (current) | 34.5 s (environment 73%, 271 jsdom creations, 432 s) | 7,989 pass |
| `--environment=node` | 13.7 s | 14 files / 105 tests fail (they need a DOM), 257 files pass |
| `--environment=node --no-isolate` | **3.3 s** | the same 14 files fail, **no additional failures** |

## 2. Configuration findings [R unless marked]

`d:\Git\DNDCharSheet\vite.config.ts` (no separate vitest config) `test:` block:
- `environment: 'jsdom'` for every file, `globals: true`, `setupFiles: ['./src/test-setup.ts']`, `testTimeout: 15000` (with a comment explaining it), `coverage: { provider: 'v8', reporter: ['text','lcov'] }`.
- Not set: `pool`, `isolate`, `maxWorkers`, `hookTimeout`, `environmentMatchGlobs`/`projects`, `include`/`exclude`, `restoreMocks`/`clearMocks`/`unstubGlobals`, `retry`, `sequence`, a global `fast-check` seed.
- Zero `@vitest-environment` comments in any test file, so all 496 files pay for jsdom.
- `package.json` scripts: only `"test": "vitest run"`. No `test:logic`, `test:changed`, `test:coverage` or `lint` script, though `eslint.config.js` exists.
- `src/test-setup.ts`: imports jest-dom matchers and `fake-indexeddb/auto`, stubs `matchMedia`, `scrollIntoView`, `scrollTo`. No `afterEach` cleanup of localStorage, mocks or `document.body`. (RTL auto-cleanup works because `globals: true`.)
- Vitest 5.0.5, jsdom 30.1.1, Node 24.15 locally, `.nvmrc` 20, CI uses Node 22.
- Vite prints a warning on every run: `vite.config.ts` and `src/build/vite-plugin-sw-precache.ts` import `./types`, `../sw/types` and the plugin without file extensions, unsupported by `configLoader: 'native'` (planned default). Not a test failure but noise in every log.
- `.vitest/` is gitignored; `.agents/` is gitignored.
- `tsconfig.app.json` includes all of `src`, so test files are type-checked by `npm run typecheck`.

Which tests need jsdom (static scan, then verified by the node run):
- 257 files pass in node: 207 in `src/logic`, 34 in `src/data`, 9 in `src/storage`, 1 in `src/styles` minus the 14 below; plus 5 under `src/components` that my regex marked as DOM-free but I did not run in node (they may also pass).
- 14 files in those folders need a DOM: 8 storage tests (`localStorage is not defined`: backup-reminder, backup-service, character-manager, dm-snapshots, restore-service, snapshot-service, snapshot-settings; `FileReader` in portrait-codec), `logic/__tests__/share-link.test.ts` and `event-log-damage.test.tsx` (`document`), `sub-tab-store` and `tab-order-store` (`localStorage`), `logic/assistant/__tests__/completeness-cross-surface.test.tsx` (`localStorage`), `logic/assistant/__tests__/engine.test.ts` (`Storage`). Keep these in jsdom (or give them `happy-dom`, not evaluated).
- All 13 `src/hooks` tests and about 206 `src/components` tests are real component tests and need jsdom.
- `scripts/__tests__/spell-extract.test.ts` is the 496th file (outside `src`); it is pure logic and should join the node group [I].

`isolate:false` risk, measured: the 257 node-capable files show no cross-file interference without isolation (3.3 s run, same 14 DOM failures only). For the jsdom files it is **not safe today**: run F fails 104 files, with "Found multiple elements with the role button..." (DOM from the previous file stays in the shared `document`), leftover `localStorage`, and a worker teardown timeout in `RestDialogs.test.tsx` [M]. Shared-state sources I found in non-test code [R]: module-level caches `creatureCache` (`components/command-palette/dmIndex.ts:45`), `cachedItems` (`logic/dm-magic-economy.ts:157`), `cache` (`logic/quick-rules.ts:250`), `shopCache` (`logic/starting-equipment.ts:236`), listener sets (`logic/dm-search-source.ts:10`, `storage/character-manager.ts:49`, `storage/local-storage.ts:14`), plus the global `fake-indexeddb` databases and `localStorage`. To check a candidate group: run it with `--no-isolate`, then again with `--sequence.shuffle`, and compare failures against the isolated run. `pool: 'vmThreads'` was **not** tried (not measured).

## 3. Root causes of slowness and flakiness

1. **jsdom per file (measured).** 805 s of 1,550 s tracked time (52%). The 257 node-capable files cost about 15 s of actual test time but about 257 x 1.6 s of environment setup [I from the per-file average]. This is also contention: it competes with the wizard files for the same cores.
2. **Wizard tests walk the whole wizard in every test (measured and read).** `CreationWizard.tsx` is a 2,503-line, 108 KB component. Each test renders it and clicks through 5 to 8 steps with `fireEvent`, and each click re-renders the whole component. Evidence: 19 files, 188 tests, 148 s idle; 35 to 64 `getByRole`-family calls per file (`spells` 64, `reorder` 41, `batch2` 37, `CreationWizard.test` 35, `equipment` 30).
   - Per-render rebuilds: `previewOnce()` (line 564) only covers two call sites. `buildCharacter()` is still called directly in render at lines 545, 553, 2288, 2298, 2307, 2354, 2381, 2382, 2397 (the ones from 2288 are in the current step's JSX, so each render pays 1 to 4 full character builds) [R]. The earlier fix (295 s to 14 s) was the same class of problem. Expected saving unmeasured; test by timing `CreationWizard.spells` alone (14.3 s baseline).
   - `wizard-test-helpers.tsx` `pickClassSkills()` calls `screen.getAllByRole('checkbox')` up to 20 times over the whole document; `chooseSpecies` uses `getByRole('checkbox', {name})`. `CreationWizard.spells.test.tsx` `pickAll`/`checkedCount` call `within(group).getAllByRole('checkbox')` repeatedly on lists of dozens of spells, and `next()` queries `queryByRole('heading')` after every click. RTL's role queries compute accessibility (`getComputedStyle` per element); the repo already hit this in PricesPage and Group3Library [R: comment in `PricesPage.test.tsx:34`].
   - `CreationWizard.spells.test.tsx`: `it.each(CASTERS)` runs the full walk once for each of the 8+ casters plus one per non-caster ("barbarian never sees a Spells step" walks 8 steps, 0.9 to 16 s), so the file is a serial chain of 32 walks.
   - Duplicated drivers: `next()` is defined separately in 7 wizard test files (batch2, deity, equipment, flow, guidance, help, spells, CreationWizard.test), `goTo()` in 4, `toSpecies/toAbilities/toOrigin/toBackground` variants in about 8. Only `chooseSpecies`, `pickClassSkills`, `completeFeatures`, `completeOriginSpells`, `chooseBackground` are shared.
3. **Whole-page renders for small assertions.** `PricesPage.test.tsx` renders `DmShell` (navigation plus page, 200 to 400 table rows) 22 times; its heap reaches 742 MB. `HitPoints.test.tsx` renders the whole `CombatPage` for 48 HP-card tests (11.4 s, 75 role queries). `Navigation.routing.test.tsx` (11.9 s, 10 renders, 44 role queries), `EncounterPage` (22 renders, 135 role queries, 159 `fireEvent`), `CharacterPage` (52 tests, 70 role queries) follow the same pattern. Concrete fix per file: render the smallest component that owns the behaviour (for PricesPage, the prices table component rather than `DmShell`, keeping 2 shell tests for navigation) and query with `within(region)` or `getByTestId`.
4. **Contention sensitivity.** The 15 s `testTimeout` is wall time per test. With 19 workers on 12 cores, plus anything else on the machine, the wizard files stretch 5 to 25x and cross the limit (run A). That is the pattern in the brief ("passes alone, times out in parallel"). Raising timeouts does not fix it (fix-errors steering); lowering the per-test work does.
5. **Things that are not a problem [M]/[R]:**
   - `userEvent` is used in only 3 files; `fireEvent` in 174. No `userEvent` delay problem.
   - Fake timers in 20 places, `setTimeout` in 12, no skipped/todo/only tests anywhere.
   - Console noise is small: 11 `stderr` blocks and 10 "not wrapped in act" warnings in run E, in `RedeemCodeBox.award` (3), `WelcomeRestore` (2), `Navigation.routing` (2), `PageLoader`, `AdvancementPage`, `UxPolishQuickwins`, `CreaturesTab`. These are missing `await`/`act` and worth fixing for correctness, not speed.
   - Only 6 `React.lazy` routes (`App.tsx:69-84`); the tests that render `App` pay those chunk loads once per test, but the share of time is not visible in my data [I].
   - Large data modules (`monsters.json` 1.3 MB, `spells.ts` 490 KB, `shop-catalog.ts` 287 KB, `classes.ts` 244 KB, `magic-items.ts` 243 KB) are imported by many files, but import is only 7% of tracked time, and a node project with `isolate:false` would load them once per worker.
   - No snapshots, 8 `vi.mock` calls, so little coupling to mocked internals.
6. **Time and randomness.** `Math.random` is stubbed in the only two tests that use it (`DmgGenerators.test.tsx:132-141`, `ShopMenu.test.tsx:135-139`; the first restores it by hand, not in `afterEach`, so a failing assertion leaks the stub). 24 `Date.now()`/`new Date()` uses in tests (not audited one by one). 14 fast-check files run the default 100 runs unless `numRuns` is given (`numRuns` appears in about 13 places); there is no global seed, so a failure needs the printed seed to reproduce.

## 4. Quality and coverage findings

- **Coverage reporting is configured but broken.** `coverage.provider: 'v8'` is set, but `node_modules/@vitest/coverage-v8` and `coverage-istanbul` do not exist and there is no script, so `vitest run --coverage` would fail with a missing-package error. I did not install anything and did not run it. To enable: add `@vitest/coverage-v8` at the same version as vitest (5.0.x) as a devDependency, add `"test:coverage": "vitest run --coverage"`, set `coverage.include: ['src/**/*.{ts,tsx}']` and `exclude` for `**/__tests__/**`, `src/data/**` generated files and `src/sw.ts`, then set no thresholds until a baseline is recorded.
- **Static gap scan (direct imports only, so it overstates gaps).** 165 non-test modules under logic/storage/data/hooks/components are not imported by name in any test file; 20 are under logic, storage or hooks (the rest are components covered through page tests). The ones with real logic: `logic/origin-open-items.ts` (205 lines), `hooks/usePortrait.ts` (112), `logic/party-roster.ts` (97), `hooks/useLongPress.ts` (93), `hooks/useUndoToast.ts` (91), `logic/dangling-state.ts` (86), `hooks/useFocusTrap.ts` (79), `hooks/usePersistedExpanded.ts` (64), `hooks/useViewMode.ts` (61), `storage/local-storage.ts` (57), `hooks/useHashRoute.ts` (54). They may be covered indirectly; only a coverage run settles it. `storage/local-storage.ts` (the safe-localStorage wrapper with error listeners) is the one I would test first.
- **Areas you asked about are covered.** Derived values: ~30 `*-golden.test.ts` files (speed/AC, resources, advancement, multiclass HP/derived/spellcasting, exhaustion, conditions) plus `golden-coverage.test.ts` as a completeness guard. Completeness model: `completeness-golden`, `-property`, `-anchors`, `-rule`, `-cross-surface`, `random-completeness`, `data/completeness-oracle`. Share codec: `share-codec`, `share-link`, `share-validate`, `share-portrait`, `ShareLinkPanel`, `SharedCharacterViewer`. Sanitizers/storage: `companions-sanitize`, `storage/migration`, `snapshot-logic.property`, `portrait-codec`, 11 storage service tests. Wizard gating: `CreationWizard.gating`, `exhausted-picks`, `skill-duplicates`, `proficiency-duplicates`, `SkillsStep.classLists`. No obvious missing module in these areas.
- **Redundancy (limited review, [I]).** Seven wizard files each re-walk the same first four steps with a locally defined driver; `CreationWizard.spells` repeats the walk per caster, where most assertions are about the Spells step only. The golden files are already table-style (`STARTING_CHOICES` is shared by `starting-choices-golden` and the spells wizard test). I did not read the 800-line `resources-golden.test.ts` or the 510-line `advancement-golden.test.ts` for duplicate assertions.
- **Brittleness (counts, tsx files).** `getByRole` family 3,270 calls, `ByTestId` 830, `ByLabelText` 968, `ByText` 660, class-name assertions only 25. That is a healthy accessibility-first style; the risk is exact-copy matching in `getByRole(..., {name})` and `getByText`, which break on wording changes. Not quantified further.
- **No skipped, todo or `.only` tests; no snapshots.**
- **CI.** `.github/workflows/pages.yml` runs `npm ci`, `npm run typecheck`, `npm run build`, then deploys. **It never runs `npm test`**, so a failing test does not block deploy. Node 22 in CI vs `.nvmrc` 20.
- **Lint for tests.** `eslint.config.js` has recommended + react-hooks rules and turns off `no-explicit-any` for tests. No `eslint-plugin-testing-library` or vitest plugin, and no `lint` script.

## 5. Structure and tooling

- Layout: tests live in `__tests__` next to the code (`src/logic/__tests__` 213 files, `src/components/<area>/__tests__`, `src/storage/__tests__`, `src/data/__tests__`, `src/hooks/__tests__`) with `*.test.ts(x)` names, plus `golden`, `property`, `oracle` suffixes. Consistent.
- Shared helpers exist in four places only: `components/companions/__tests__/helpers.ts`, `components/creation/__tests__/wizard-test-helpers.tsx`, `logic/__tests__/breakdown-helpers.ts`, `components/pages/sheet-helpers.ts`. There is no shared character factory or render wrapper. Local factories are re-declared per file: `buildCharacter` (6 variants), `makeCharacter` (4), `makeChar` (2), `makeWizard` (2), `blankChar`, `mkCharacter` (all over `createCharacter(...)` from `storage/character-store`).
- Repeated boilerplate: `localStorage.clear()` appears in 99 test files, restore/reset mocks in 46.
- No local quick subset exists. Vitest already supports `--changed` and `vitest related <file>`; nothing wraps them.

## 6. Ranked opportunities

Time figures are against the idle baseline of 87.8 s.

| ID | Opportunity | Problem | Evidence | Expected impact | Effort | Risk | First step |
|---|---|---|---|---|---|---|---|
| O1 | Node project for pure tests | All 496 files pay jsdom (52% of worker time) | 257 files pass in node (13.7 s vs 34.5 s on the 271-file slice) | About -20 to -25 s per full run [I: 257 x 1.6 s / ~19 workers]; lower contention for wizard files | S | Low: the 14 DOM files must stay in jsdom | Add a vitest `projects` entry (node: `src/logic`, `src/data`, `src/storage`, `src/styles`, `scripts`; jsdom: the rest) and add `// @vitest-environment jsdom` to the 14 files listed in `node-env-failing-files.txt`. Run the full suite twice. |
| O2 | `isolate:false` for the node project | A worker is spawned per file | `--no-isolate` on the slice: 13.7 s to 3.3 s, no new failures | About -3 to -8 s more [I]; the node group drops to ~3 s | S | Low-medium: module caches (`quick-rules`, `starting-equipment`, `dm-magic-economy`, `dmIndex`) and `fake-indexeddb` are shared | Do after O1; run once with `--sequence.shuffle` to look for order dependence. |
| O3 | Split `CreationWizard.spells.test.tsx` | One file is the critical path of the whole run | 37.5 s idle, 14.3 s alone, 221.8 s loaded; it is the slowest file in every run | -15 to -25 s of wall time [I] after O1, because the tail is this file | S | Low | Split by describe (Spells step per caster in 2 or 3 files by class list, Review-step tests in another). Files in different workers run in parallel; tests inside a file never do. |
| O4 | Stop rebuilding the preview character in render | `buildCharacter()` still called 9+ times from render outside `previewOnce()` | `CreationWizard.tsx` lines 545, 553, 2288, 2298, 2307, 2354, 2381, 2382, 2397; previous similar fix 295 s to 14 s | Unmeasured; time `CreationWizard.spells` alone before and after (baseline 14.3 s) | S | Low-medium: confirm no state is mutated between calls in the same render | Replace those calls with `previewOnce()` and re-run the wizard folder. Also gives real users a faster wizard. |
| O5 | Shared wizard driver and cheaper queries | `next()`/`goTo()`/`toX()` duplicated in 7 to 10 files; role queries over big DOMs | 35 to 64 role queries per big wizard file; `pickClassSkills` loops `getAllByRole('checkbox')` up to 20x | Unmeasured; 148 test-seconds in this folder, so even -25% is -35 worker-seconds | M | Low | Move `next`, `goTo`, `toSkills`, `toAfterAbilities`, `pickAll` into `wizard-test-helpers.tsx`; in loops use `container.querySelectorAll('input[type=checkbox]:not(:checked):not(:disabled)')` or `getByLabelText`; keep role queries for the assertions that test accessibility. Measure `spells` alone first. |
| O6 | Render the smaller component in page-level tests | Whole `DmShell`/`CombatPage`/`App` per test; 742 MB heap in PricesPage | PricesPage 11 s/22 renders, HitPoints 11.4 s/48 tests, Navigation.routing 11.9 s, EncounterPage 10.7 s, CharacterPage 10.8 s | Each file perhaps -30 to -50% [I]; about -25 worker-seconds total | M | Medium: loses a bit of integration coverage; keep 1 to 2 shell-level tests per page | Start with PricesPage and HitPoints (clear component boundary). |
| O7 | Global cleanup in `src/test-setup.ts` | `localStorage.clear()` in 99 files; mock stubs hand-restored | `DmgGenerators.test.tsx:132-141` restores `Math.random` by hand | Removes ~99 boilerplate lines; prerequisite for sharing environments (O8); less cross-test leakage | S | Low | Add `afterEach(() => { localStorage.clear(); sessionStorage.clear(); document.body.style.cssText=''; })` and `restoreMocks: true`, `unstubGlobals: true`; run the full suite. |
| O8 | Share jsdom between component files | 239 files x about 1.6 s of environment setup | `--no-isolate` full run 49.3 s (-44%) but 104 files fail | -20 to -35 s [I] if made to pass | L | High: DOM, localStorage, module caches leak between files (errors "Found multiple elements...") | Only after O7: run `--no-isolate` per folder (`src/components/shared` first), fix leaks, then opt folders in. Also try `pool: 'vmThreads'` (not measured). |
| O9 | Load robustness for the wizard timeouts | 15 s limit breached at 5 to 16x slowdown | Run A: 11 timeouts in 8 files; idle max test 2.0 s | Removes the recurring flake class once O3 to O5 cut per-test cost; no timeout change | n/a | n/a | Do O3 to O5; keep `testTimeout: 15000`. Optionally measure `maxWorkers` at about the physical core count (12 or `50%`) over several idle runs; my runs B to D were confounded. |
| O10 | Run tests in CI | Deploy workflow never runs `npm test` | `.github/workflows/pages.yml` steps: `npm ci`, `typecheck`, `build` | Quality gate: a red test blocks deploy | S | Low (adds minutes; ~90 s plus install) | Add `npm test` before `npm run build`; align Node (22 vs `.nvmrc` 20). |
| O11 | Make coverage work | `provider: 'v8'` set, package not installed | `node_modules/@vitest/coverage-v8` missing | Real coverage numbers; settles the 165-module gap list | S | Low | Add the matching `@vitest/coverage-v8` devDependency and `test:coverage` script; record a baseline before any threshold. |
| O12 | Quick-iteration scripts | Every local run is the full 88 s | Only `"test": "vitest run"` | Logic loop becomes ~3 to 14 s after O1/O2; changed-only runs typically seconds | S | Low | Add `"test:logic"` (node project), `"test:changed": "vitest run --changed"`, `"test:related": "vitest related"`. |
| O13 | Shared factories and render helpers | 6+ local `buildCharacter` variants, 4 `makeCharacter`, per-file `Harness` wrappers | Section 5 | Less duplication, one place to change when `Character` changes | M | Low | Create `src/test-utils/` with `makeCharacter(overrides)` and `renderWithProviders`; migrate on touch, not in one sweep. |
| O14 | Fix act warnings and stderr noise | 10 act warnings, 11 stderr blocks | `RedeemCodeBox.award` 3, `WelcomeRestore` 2, `Navigation.routing` 2, and 4 more files | Correctness: warnings often mean an unawaited async update | S | Low | `await findBy...`/`act` in those 7 files; later make `console.error` fail tests via setup. |
| O15 | Test the untested hooks/logic | Direct-import scan lists `storage/local-storage.ts`, `origin-open-items.ts`, `party-roster.ts`, `dangling-state.ts`, 8 hooks | Section 4 | Quality | M | Low | Run O11 first; write tests only for modules with uncovered branches, starting with `local-storage.ts`. |
| O16 | Lint for tests | No `lint` script, no testing-library or vitest plugin | `package.json`, `eslint.config.js` | Catches `getByRole` misuse, missing `await`, focused tests | S | Low | Add a `lint` script; add `eslint-plugin-testing-library` and `@vitest/eslint-plugin` (new devDependencies) with rules scoped to `__tests__`. |
| O17 | Quiet the Vite config warning | Extensionless imports in `vite.config.ts` / `vite-plugin-sw-precache.ts` print a warning in every run | Top of every log | Cleaner logs | S | Low | Add `.ts` extensions (check `tsconfig.node.json` allows it). |

## 7. Recommended order and expected full-run time

Baseline idle run: **87.8 s** (measured). Later numbers are estimates [I].

1. **O1** node project (plus the 14 jsdom exceptions and `scripts/`): about **65 s**.
2. **O2** `isolate:false` for that project, **O7** global cleanup, **O12** scripts, **O10** CI test step, **O11** coverage setup: about **60 s**; local logic loop about 3 s.
3. **O3** split the spells file and **O4** `previewOnce` in `CreationWizard.tsx`: about **45 to 50 s**, and the wizard no longer sets the run's critical path. Measure `CreationWizard.spells` alone before and after (baseline 14.3 s).
4. **O5** shared wizard driver and cheaper queries, **O6** smaller renders for PricesPage/HitPoints/Navigation.routing: about **40 to 45 s**; 7x timeout headroom grows toward 15x.
5. **O14**, **O13**, **O15**, **O16**, **O17** as quality work.
6. **O8** (shared jsdom) last, folder by folder: could reach about 25 to 30 s, but it carries the real risk.

## 8. Open questions

1. What else was using the CPU during run A (287 s) and during the 327 s run in the brief? If other agent sessions run vitest at the same time on this machine, a lower `maxWorkers` is worth measuring on repeated idle and loaded runs; I could not prove it.
2. Should CI run the tests (O10), and should it block deploy?
3. May I add devDependencies (`@vitest/coverage-v8`, and optionally the two lint plugins)? I installed nothing.
4. Is it acceptable to cut a few of the whole-page integration tests down to component-level tests (O6), keeping one shell-level test per page?
5. Should the 14 DOM-using logic/storage files stay in jsdom, or move to `happy-dom`/a localStorage polyfill in the node project (not evaluated)?

## Raw files (all in `d:\Git\DNDCharSheet\.agents\tasks\test-suite-evaluation\`)

- `full-run.log/json` (run A), `full-run-w6.*` (B), `full-run-w10.*` (C), `full-run-w14.*` (D), `full-run-default2.*` (E, clean baseline), `full-run-noisolate.*` (F), `analysis-default2.txt`.
- `alone-spells.log`, `alone-wizard.log`, `alone-reorder.log` (the three files alone).
- `node-env-run.log/json`, `node-noisolate.log`, `jsdom-logic-baseline.log`, `node-env-failing-files.txt`, `node-candidates.txt`, `classify.csv`, `untested.txt`.
- Helper scripts: `analyze.cjs`, `split.cjs`, `untested.cjs`, `run-node.ps1`.

Limits: I did not read every large test file for duplicate assertions, did not run coverage (package missing), did not try `pool: 'vmThreads'`, and did not profile CPU inside the wizard component. The effect sizes for O4 to O6 are not measured yet.

## 9. Outcome (final step)

Final idle full run, plain `vitest run`: **58.58 s** (502 files, 9,955 tests, all pass, nothing on stderr) against the 87.8 s baseline, a 33% cut (-29.2 s). The program's estimate after all groups was 40 to 45 s, so the later groups fell short.

### Measured time per group vs the report estimate

| After group | Opportunities | Report estimate | Measured | Reading |
|---|---|---|---|---|
| 1 | O1, O2, O7, O12, O17 | about 60 s | 61.4 s (57.6 to 61.4 across runs) | Matches. |
| 2 | O10, O11, O16 | about 60 s (no speed goal) | 60.7 s | Matches. |
| 3 | O3, O4, O5 | 45 to 50 s | 60.9 s | Not reached. The run is bound by total CPU across workers, not by one critical file. |
| 4 | O6, O13 | 40 to 45 s | 58.4 s | Not reached. O6 covered two files only. |
| 5 | O14, O15 | no speed goal | 62.2 s | Run-to-run noise (58 to 62 s). |
| Final | all | 40 to 45 s | **58.6 s** | |

All of the speed gain came from group 1 (jsdom no longer created for 272 pure files). Groups 3 and 4 gave quality and structure gains (previewOnce, split wizard files, shared drivers), not wall-clock gains, because the remaining time is CPU-bound jsdom setup (env 39%) plus test work (39%) across about 19 workers.

### Outcome per opportunity

| ID | Outcome | Notes |
|---|---|---|
| O1 | Done | Node project for src/logic, src/data, src/storage, src/styles, scripts; 14 DOM files carry `// @vitest-environment jsdom`. |
| O2 | Done | `isolate: false` for the node project; 272 files in about 5 s, passing under `--sequence.shuffle` (run twice). |
| O3 | Done | Spells wizard file split into four files. The longest file went from 37.5 s (14.3 s alone) to 17.5 s, but total time did not move. |
| O4 | Done | All render-time `buildCharacter()` calls use `previewOnce`; new test pins the build count and Back/Next determinism. |
| O5 | Partly done | Shared `src/test-utils/wizard-driver.tsx`; migrated on touch (spells files, batch2, batch3, flow, reorder). Other wizard files keep a local `next`. |
| O6 | Partly done | HitPoints and PricesPage render the smaller component. Navigation.routing, EncounterPage and CharacterPage unchanged. |
| O7 | Done | Global afterEach cleanup plus restoreMocks, unstubGlobals, unstubEnvs. The 99 per-file `localStorage.clear()` lines were not removed (no need). |
| O8 | Deferred | Sharing jsdom between component files was not attempted. Next step: after O7, run `--no-isolate` per folder (src/components/shared first), fix leaks, opt folders in, and try `pool: 'vmThreads'`. Risk is high: the earlier `--no-isolate` run failed 104 files (DOM, localStorage and module caches leaking between files, a teardown timeout in RestDialogs). Possible gain about 20 to 35 s. Recorded in FUTURE-FUNCTIONALITY.md. |
| O9 | Done (no timeout change) | `testTimeout` stays 15 s. A worker cap was measured and rejected (cap 12 was about 10% slower; cap 16 noisy). No timeouts in any run of groups 1 to 5. |
| O10 | Done | `npm test` added to the Pages workflow before build. |
| O11 | Done | `@vitest/coverage-v8`, `test:coverage` script, no thresholds. |
| O12 | Done | `test:logic`, `test:changed`, `test:related`. |
| O13 | Partly done | `src/test-utils/render-helpers.tsx`; only HitPoints migrated. The remaining local factories migrate on touch. |
| O14 | Done | Full run prints nothing on stderr (two download-anchor tests now spy on the click). The act warnings from the report no longer appear. |
| O15 | Partly done | Tests for `storage/local-storage.ts`, `sw-register.ts`, `downscaleImage`. Not covered: the other hooks and logic modules listed in section 4 (origin-open-items, party-roster, dangling-state, and so on). |
| O16 | Partly done | `lint` script added. The testing-library and vitest ESLint plugins were tried, produced 1,131 errors and were removed. Adopt rule by rule later. |
| O17 | Done | Vite config warning gone. |

### Node version decision
`.nvmrc` 20 to 22 and `engines` `>=20` to `>=22.12`. Vitest 5.0.5 requires Node ^22.12 or ^24 (Vite 8: ^20.19 or >=22.12), so Node 20 cannot run the suite. CI already used 22.

### Coverage baseline vs final
Statements 90.53 to 90.73%, branches 83.59 to 83.71%, functions 88.80 to 89.01%, lines 92.78 to 93.00%. src/storage lines 87.9 to 88.6; top-level src files 48.7 to 58.9. Next candidates: command-palette/DetailView, dm/ReferenceParts, shared/ConsumablesPanel, shared/ShortcutsHelp, pages/useXpAward.

### Open follow-ups
O8 (shared jsdom); remaining O5/O6/O13 migrations (Navigation.routing, EncounterPage, CharacterPage); the rest of O15; rule-by-rule adoption of the test lint plugins; `maxWorkers` revisit if timeouts reappear under load. USER-GUIDE.md documents no developer commands, so it was left unchanged.
