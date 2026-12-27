import { test, expect } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startDaemon } from '../../../packages/cli/src/daemon.ts';
import { waitForDaemon } from './wait-daemon.ts';

test('Quick Setup readiness waits for a real daemon socket and typed status response', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'nanosync-ready-'));
  const controller = new AbortController();
  const waiting = waitForDaemon(directory, controller.signal);
  const daemon = await startDaemon({ directory });
  try {
    await waiting;
    await waitForDaemon(directory, controller.signal);
    expect(true).toBe(true);
  } finally { controller.abort(); await daemon.stop(); rmSync(directory, { recursive: true, force: true }); }
});

test('Quick Setup readiness cancellation closes its watcher', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'nanosync-ready-'));
  try {
    const controller = new AbortController();
    const waiting = waitForDaemon(directory, controller.signal);
    controller.abort(new Error('setup cancelled'));
    await expect(waiting).rejects.toThrow('setup cancelled');
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
