import { test, expect } from 'bun:test';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claimDesktopWindow } from './single-instance.ts';

test('second launch focuses existing owner; closing permits reopening', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'nanosync-window-'));
  const socket = join(directory, 'window.sock');
  let focusCount = 0;
  const first = await claimDesktopWindow(socket, () => { focusCount++; });
  try {
    expect(first.primary).toBe(true);
    expect(statSync(socket).mode & 0o777).toBe(0o600);
    const second = await claimDesktopWindow(socket, () => { throw new Error('must not create a second owner'); });
    expect(second.primary).toBe(false);
    expect(focusCount).toBe(1);
    await second.close();
    await first.close();
    const reopened = await claimDesktopWindow(socket, () => {});
    expect(reopened.primary).toBe(true);
    await reopened.close();
  } finally { await first.close().catch(() => {}); rmSync(directory, { recursive: true, force: true }); }
});
