import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export type AuthPhase = 'setup' | 'fresh-bootstrap' | 'enrollment-owner' | 'denial-recovery'
  | 'fresh-owner-lockout' | 'migration-seed' | 'migration-upgrade' | 'migration-preservation'
  | 'migration-auth' | 'migration-verifier' | 'typescript-reopen' | 'migration-envelope' | 'cleanup';

const source = fileURLToPath(new URL('./server-auth.ts', import.meta.url));
const lines = readFileSync(source, 'utf8').split('\n');
const escapedSource = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const frame = new RegExp(
  `^    at (?:[A-Za-z_$][A-Za-z0-9_$.<> ]* \\()?${escapedSource}:(\\d{1,4}):(\\d{1,4})\\)?$`,
);

export function formatAuthFailure(phase: AuthPhase, error: unknown): string {
  let coordinate = 'unknown';
  if (error instanceof Error && typeof error.stack === 'string') {
    for (const line of error.stack.split('\n')) {
      const match = frame.exec(line);
      if (!match) continue;
      const row = Number(match[1]), column = Number(match[2]);
      if (row < 1 || row > lines.length || column < 1 || column > lines[row - 1]!.length + 1) continue;
      coordinate = `server-auth.ts:${row}:${column}`;
      break;
    }
  }
  return `server-auth: failed phase=${phase} source=${coordinate}`;
}
