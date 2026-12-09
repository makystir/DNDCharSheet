---
inclusion: always
---
# Running tests

- Run every vitest command as a background job that writes to a log (for example under
  `d:\Git\DNDCharSheet\.agents\`), then poll the log. Foreground vitest runs hang in this
  environment.
- Never run two vitest processes at the same time. Parallel runs starve each other and cause
  15 s timeouts in the wizard tests.
- While iterating use the quick scripts: `npm run test:logic` (node project, a few seconds),
  `npm run test:changed` (files affected by uncommitted changes) and
  `npm run test:related -- <file>`. Run the full suite (`npm test`) once at the end.
- Do not raise `testTimeout`. Fix the slow or flaky test instead.
