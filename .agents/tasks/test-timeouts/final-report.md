# Test timeouts: final report

Repo d:\Git\DNDCharSheet, branch main, base e151a40. Commits: 24243f1, b27620d, a27ffbe, bb2ac4a, plus the worker-budget commit (local, not pushed).
Sources: diagnosis.md, diag-review.md (APPROVED), fix-notes.md, proof.md, runs.csv.

## Verdict
No timeouts and no failures in the 7 proof runs (10,543 tests each). The scenario that triggers the
problem (user active in another window, screen unlocked) was NOT reproduced after the fix, because the
user was away for every run. The fix is proven when the machine is idle and under forced throttling
only in a limited way (see Remaining risks). Do not read this as proof for the active-user case.

## Root cause
While the user works in another window, Windows can apply EcoQoS (power throttling) to the vitest worker
processes and run them on the 4 E-cores (logical processors 16 to 19 of an i7-12700KF). 19 workers then
share 4 slow cores. Every test runs 8 to 9 times slower, the heaviest wizard tests (CreationWizard.spells,
spells-casters-b, spells-review, preview, JournalPage, DmLookupOverlay) pass the 15 s timeout, and total CPU
sits near 25%. The terminal tool hangs came from the same condition: a throttled shell competing with 19
throttled workers was about 11x slower (median 2.9 s to start a shell and list the repo, against 0.2 s).
Throttle state is not inherited by child processes, and vitest starts about 249 node processes per run, so
each one is a fresh decision by Windows.

Evidence: forcing EcoQoS on node (q1) reproduced the real slow run (b1) in time (313 s vs 410 s), timeouts,
slowdown per test and CPU level. Locked-screen runs were always fast. Memory, ordinary CPU contention (6,
12, 18 busy processes), Defender, disk, timer resolution and the samplers were each ruled out with data.
CI does not time out because it has 2 real cores and 2 workers.
Caveat (diag-review): a naturally slow run was never recorded with the per-core sampler, so "Windows
does this while the user is active" rests on inference plus the forced reproduction.

## What changed
- b27620d `scripts/vitest-global-setup.ts` + `scripts/vitest-ecoqos-optout.ps1`, wired in `vite.config.ts`
  as `test.globalSetup`. On Windows (not CI, not `VITEST_NO_QOS=1`) a hidden PowerShell helper calls
  `SetProcessInformation(ProcessPowerThrottling, ControlMask=1, StateMask=0)` on the vitest process and
  every descendant (checked every 100 ms) and exits with vitest. One helper per run (`VITEST_QOS_HELPER` guard).
- a27ffbe `package.json`: `test:ci-log`, `test:summary` (`scripts/test-summary.mjs`), `test:safe`
  (`--maxWorkers=4`). `running-tests.md` steering rewritten.
- 24243f1 flaky `Navigation.choicesBadge` "shows no badge when nothing is owed": the fixture owed species and
  background and only passed because it read the tab before the character loaded. It now uses a complete
  origin, asserts the owed count is 0 and waits for the character to load. `seed()` waits for the DB delete.
- Worker budget (final-review finding 1 and 2): `scripts/vitest-workers.ts` sets `maxWorkers = min(threads - 1, (RAM MB - 4096) / 1200)`, with a `VITEST_MAX_WORKERS` override (`--maxWorkers` on the CLI still wins). 1200 MB per worker comes from proof.md (about 22.7 GB used with 19 workers on 32 GB). The desktop still gets 19 workers (min(19, 23)), so its speed is unchanged: full suite 58.6 s, 10,549 tests (6 new for the helper), 0 failures, 0 timeouts. A 16 GB laptop with 16 threads would get 10 workers. Unit tests: `scripts/vitest-workers.test.ts`.
- `testTimeout` stays 15000; pool stays default.

## Durations (full suite, one run at a time)
| condition | seconds | timeouts |
|---|---|---|
| Before, user active (b1, b3, b5) | 410, 312, 314 | 13, 1, 7 |
| Before, forced EcoQoS (q1) | 313 | 7 |
| Before, not throttled (b8, b9, q2) | 55.7 to 56 | 0 |
| After, no load (r1 to r5) | 56.3, 56.9, 56.4, 56.9, 57.5 (avg 56.8) | 0 |
| After, 6 busy processes (l1, l2) | 81.3, 81.7 | 0 |
| After, `--maxWorkers=2` (CI-like, fix-notes) | 207.8 | 0 timeouts, 1 flaky failure, since fixed |
| Last full run (fix-notes) | 54.9 | 0 |
| After the worker budget change (19 workers) | 58.6 | 0 |

The 207.8 s CI-like figure is `--maxWorkers=2` on the 20-thread desktop, not a real 2-core machine, and no re-run after the flaky fix was recorded. Treat the CI time (about 4 to 6 minutes) as an estimate.

## Remaining risks
1. Unproven for the real trigger: no run with the user active and screen unlocked after the fix. The
   helper was shown to switch workers to opted-out state (`1/0`) and to restore speed under the idle machine,
   but only the forced-throttle test (below) approximates the trigger.
2. Each new worker is opted out within up to about 100 ms of starting, so the first moments of a worker
   can still be throttled. The `powercfg` step below closes that gap.
3. Forced-EcoQoS conflict run (p2-fix-eco) was still slow (199 s, 3 timeouts) because the test watcher
   re-applied throttling after the helper. That is artificial, but it shows that any other tool forcing
   EcoQoS on node would defeat the helper.
4. `test:safe` (4 workers) was proven only as a configuration under forced EcoQoS in diagnosis (q4: 299 s, 0
   timeouts), not as the npm script itself.
5. The "every command returns -1 until the IDE is restarted" state was never reproduced.
6. If a slow run recurs (about 25% CPU, many timeouts), that refutes or limits this root cause; capture
   `qos.ps1` data during that run before changing anything else.

7. The laptop (the user's real machine) was not measured. Its RAM and core layout decide the worker count, and EcoQoS may not apply if it has no hybrid cores. The helper and the budget are only validated on the desktop.
8. `powercfg` is the only complete fix for the first ~100 ms of each worker; it is recommended in the steering, not optional.

## Steering check
`running-tests.md` lists `test:ci-log`, `test:summary`, `test:safe`, `test:logic`, `test:changed` and
`test:related`; all exist in package.json. The numbers it quotes (56 s, 19/12/8/6 workers = 56/64/83/100 s)
match runs.csv and the diagnosis. `test:ci-log` and `test:summary` were run in fix-notes (57.9 s, 54.9 s).
The steering says the helper "can" throttle, which matches the inference caveat.

## Manual steps for the user
(Step 2 is the open verification: please run it on the laptop and the desktop and report.)
1. Administrator prompt: `powercfg /powerthrottling disable /path "C:\Program Files\nodejs\node.exe"`
   (undo with `reset`). Recommended; it also covers the first moments of each worker.
2. Verification run while you work in another window, screen unlocked:
   `powershell -File d:\Git\DNDCharSheet\.agents\tasks\test-timeouts\run-exp.ps1 -Name p2-active`.
   Expect about 60 s and no timeouts in `p2-active.log`, node states `1/0` in `p2-active.qos.csv`.
3. Optional: Defender exclusions for `d:\Git\DNDCharSheet`, `node_modules`, `%TEMP%`, `node.exe`. They were not
   the cause and their effect was not measured.
4. Close heavy apps (LM Studio, Chrome tabs) during full runs; 6 extra busy processes cost about 25 s.
5. If a run is slow anyway: wait for it, then use `npm run test:safe`. Do not start a second run.
