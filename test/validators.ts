/** Runs a checker from outside the package: veraPDF, qpdf, pyHanko, openssl. */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';

/**
 * `spawnSync` with text out. A checker that is not on the path comes back with `error` set, and the test says so and goes on; under `CASTER_VALIDATORS=required`, which `prerelease` sets, it throws, so a release cannot pass on checks that never ran. veraPDF that wrote nothing counts as missing: it is a shell script that starts Java.
 */
export function validator(command: string, args: string[]): SpawnSyncReturns<string> {
  const run = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (process.env.CASTER_VALIDATORS === 'required' && (run.error || (command === 'verapdf' && !run.stdout)))
    throw new Error(`${command} did not run, and CASTER_VALIDATORS=required: ${run.error?.message ?? run.stderr}`);
  return run;
}
