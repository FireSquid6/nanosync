import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { formatAuthFailure } from './server-auth-failure.ts';

test('actual failure formatter emits only a fixed phase and validated fixture coordinate', () => {
  const source = fileURLToPath(new URL('./server-auth.ts', import.meta.url));
  const error = new Error('synthetic secret: never emit');
  error.stack = `Error: synthetic secret\n    at status (${source}:1:1)\n    at ${source}:2:1`;
  assert.equal(formatAuthFailure('migration-auth', error),
    'server-auth: failed phase=migration-auth source=server-auth.ts:1:1');
  error.stack = `Error: secret\n    at ${source}:2:1`;
  assert.equal(formatAuthFailure('migration-verifier', error),
    'server-auth: failed phase=migration-verifier source=server-auth.ts:2:1');
  const pastEnd = readFileSync(source, 'utf8').split('\n').length + 1;
  for (const stack of [
    `message     at status (${source}:1:1)`,
    `    at status (/unrelated/server-auth.ts:1:1)`,
    `    at status (${source}:0:1)`,
    `    at status (${source}:${pastEnd}:1)`,
    `    at status (${source}:1:9999)`,
    `    at status (${source}:1:1) secret`,
    'secret stderr, password, token, SQL, URL',
  ]) {
    error.stack = stack;
    assert.equal(formatAuthFailure('migration-auth', error),
      'server-auth: failed phase=migration-auth source=unknown');
  }
  assert.equal(formatAuthFailure('setup', 'secret'),
    'server-auth: failed phase=setup source=unknown');
});
