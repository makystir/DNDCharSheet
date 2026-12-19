import os from 'node:os'

// Worker budget for vitest: bounded by CPU threads and by RAM, with an env override.
// Measured on the 20-thread, 32 GB desktop with 19 jsdom workers: about 22.7 GB in use at the
// peak, so roughly 1.2 GB per worker (.agents/tasks/test-timeouts/proof.md, r1 to r5).
export const MB_PER_WORKER = 1200
export const RESERVED_MB = 4096

export function computeMaxWorkers(
  env: NodeJS.ProcessEnv = process.env,
  threads: number = os.availableParallelism(),
  totalMemMb: number = Math.floor(os.totalmem() / 1048576),
): number {
  const override = Number.parseInt(env.VITEST_MAX_WORKERS ?? '', 10)
  if (Number.isFinite(override) && override >= 1) return override
  const byCpu = Math.max(1, threads - 1) // same as the vitest default
  const byRam = Math.max(1, Math.floor((totalMemMb - RESERVED_MB) / MB_PER_WORKER))
  return Math.min(byCpu, byRam)
}
