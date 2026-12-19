import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Windows puts background processes on the efficiency cores (EcoQoS). While the user works
 * in another window, every vitest worker then shares 4 slow cores and the heaviest wizard
 * tests run 8 to 9 times slower, past the 15 s timeout. This starts a small hidden helper
 * that opts the vitest process and each worker out of EcoQoS. It does nothing on other
 * platforms, on CI, or when VITEST_NO_QOS=1.
 * See .agents/tasks/test-timeouts/diagnosis.md.
 */
export default function setup(): (() => void) | undefined {
  if (process.platform !== 'win32' || process.env.CI || process.env.VITEST_NO_QOS === '1') return undefined;
  // Each project inherits this setup; one helper covers the whole process tree.
  if (process.env.VITEST_QOS_HELPER) return undefined;
  process.env.VITEST_QOS_HELPER = '1';
  const script = fileURLToPath(new URL('./vitest-ecoqos-optout.ps1', import.meta.url));
  const helper = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-RootPid', String(process.pid)],
    { stdio: 'ignore', windowsHide: true },
  );
  helper.on('error', () => {});
  helper.unref();
  return () => {
    helper.kill();
  };
}
