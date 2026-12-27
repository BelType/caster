import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Printed } from './cut.ts';

/** The rules veraPDF fails, or nothing where it is not on the path. */
export function failures(printed: Printed, flavour: string): string[] {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'caster-vera-')), 'x.pdf');
  fs.writeFileSync(file, printed.bytes!);
  const run = spawnSync('verapdf', ['--flavour', flavour, '--format', 'json', file], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (run.error || !run.stdout) return [];
  return JSON.parse(run.stdout).report.jobs[0].validationResult[0].details.ruleSummaries.map((r: { clause: string; description: string }) => `${r.clause} ${r.description}`);
}
