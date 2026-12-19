// Prints a short summary of the last `npm run test:ci-log` run from its JSON report:
// duration, counts, failed tests and timeouts. Usage: node scripts/test-summary.mjs [report.json]
import { readFileSync, existsSync } from 'node:fs';

const file = process.argv[2] ?? '.agents/test-run.json';
if (!existsSync(file)) {
  console.log(`No report at ${file}. Run: npm run test:ci-log`);
  process.exit(2);
}
const report = JSON.parse(readFileSync(file, 'utf8'));
const results = report.testResults ?? [];
const ends = results.map((r) => r.endTime).filter(Number.isFinite);
const seconds = ends.length ? ((Math.max(...ends) - report.startTime) / 1000).toFixed(1) : 'n/a';
const failed = [];
for (const file of results) {
  if (file.status === 'failed' && file.assertionResults.every((a) => a.status !== 'failed')) {
    failed.push({ name: file.name, title: '(file failed to run)', message: file.message ?? '' });
  }
  for (const a of file.assertionResults) {
    if (a.status === 'failed') failed.push({ name: file.name, title: a.fullName, message: (a.failureMessages ?? []).join(' ') });
  }
}
const timeouts = failed.filter((f) => /timed out in \d+ms/i.test(f.message));
console.log(`duration ${seconds}s, files ${results.length}, tests ${report.numTotalTests}, passed ${report.numPassedTests}, failed ${report.numFailedTests}, timeouts ${timeouts.length}`);
for (const f of failed.slice(0, 20)) {
  const kind = timeouts.includes(f) ? 'TIMEOUT' : 'FAIL';
  console.log(`${kind} ${f.name.replace(/^.*[\\/]src[\\/]/, 'src/')} :: ${f.title}`);
}
if (failed.length > 20) console.log(`... and ${failed.length - 20} more`);
process.exit(failed.length ? 1 : 0);
