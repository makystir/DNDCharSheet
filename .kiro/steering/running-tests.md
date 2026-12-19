---
inclusion: always
---
# Running tests

## Rules
- Run every vitest command as a background job that writes to a log (for example under
  `d:\Git\DNDCharSheet\.agents\`), then poll. Foreground vitest runs hang in this environment.
- Never run two vitest processes at the same time. Parallel runs starve each other and cause
  15 s timeouts in the wizard tests.
- Do not raise `testTimeout`. Fix the slow or flaky test instead.
- Never read a whole log. Run the summary command (below) or `Get-Content <log> -Tail 20`.
- While a run is going, only use cheap commands (`Get-Content -Tail`, `Test-Path`). Avoid WMI
  (`Get-CimInstance`) and extra `npx` calls: they can take over 60 s when the machine is throttled.

## Commands
- Full suite, compact output: `npm run test:ci-log` as a background job. It writes the dot-reporter
  log to `.agents/test-run.log` and the JSON report to `.agents/test-run.json`.
  Example: `Start-Process -WindowStyle Hidden powershell.exe -ArgumentList '-NoProfile','-Command','Set-Location d:\Git\DNDCharSheet; npm run test:ci-log'`
- Read the result in one short command: `npm run test:summary` prints duration, file/test counts,
  failures and timeouts (exit code 1 when anything failed, 2 when there is no report).
  A normal full run takes about 55 to 60 s.
- Iterating: `npm run test:logic` (node project, a few seconds), `npm run test:changed`
  (files affected by uncommitted changes), `npm run test:related -- <file>`. Run the full suite once at the end.
- `npm run test:safe` (`--maxWorkers=4`): fallback if a run is throttled anyway (see below).

## Why timeouts happened, and the fix
Root cause (`.agents/tasks/test-timeouts/diagnosis.md`): while the user works in another window,
Windows can put the vitest workers on the E-cores (EcoQoS power throttling; on the i7-12700KF desktop
where this was measured, 4 E-cores). 19 workers then shared 4 slow cores, the heaviest wizard tests ran
8 to 9 times slower and passed 15 s, the run took 250 to 410 s
at only about 25% total CPU, and the terminal tool stalls. Memory, Defender, disk and ordinary CPU
contention were ruled out by measurement.

The fix is `globalSetup` in `vite.config.ts` (`scripts/vitest-global-setup.ts`). On Windows it starts a
hidden helper (`scripts/vitest-ecoqos-optout.ps1`) that opts the vitest process and every worker out of
EcoQoS. It is a no-op on other platforms, on CI, and when `VITEST_NO_QOS=1`. Do not remove it.
The fix was measured on the desktop only (idle or locked screen). A run with the user active after the fix
has not been observed yet. Hybrid-core layouts differ on a laptop.
Worker count: `maxWorkers` is `min(threads - 1, (RAM MB - 4096) / 1200)` (`scripts/vitest-workers.ts`),
so a laptop with less RAM gets fewer workers. Set `VITEST_MAX_WORKERS=<n>` to override it (`--maxWorkers` on the command line wins over both). On the 20-thread,
32 GB desktop it is 19, the fastest measured (19 workers 56 s, 12 = 64 s, 8 = 83 s, 6 = 100 s).

If a run still shows about 25% total CPU and many timeouts, stop issuing commands, wait for it to end,
and use `npm run test:safe`. Do not start a second run.

## Manual steps for the user (administrator, recommended)
- `powercfg /powerthrottling disable /path "C:\Program Files\nodejs\node.exe"` in an elevated prompt
  stops Windows throttling any node.exe, including the first moments of each worker. Undo with
  `powercfg /powerthrottling reset /path "C:\Program Files\nodejs\node.exe"`.
- Windows Defender exclusions for `d:\Git\DNDCharSheet` (including `node_modules`), `%TEMP%` and
  `node.exe` may speed up file-heavy work. They were not the cause of the timeouts and their effect was
  not measured.
