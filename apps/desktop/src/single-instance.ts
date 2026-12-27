import { createServer, request } from 'node:http';
import { chmodSync, lstatSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { acquireSyncLock } from '../../../packages/cli/src/sync-lock.ts';

function focusExisting(socketPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const outgoing = request({ socketPath, path: '/focus', method: 'POST' }, response => {
      response.resume();
      response.once('end', () => {
        if (response.statusCode === 200) resolve();
        else reject(new Error('desktop focus failed'));
      });
      response.once('error', reject);
    });
    outgoing.once('error', reject);
    outgoing.end();
  });
}

export async function claimDesktopWindow(socketPath: string, focus: () => void | Promise<void>): Promise<{
  primary: boolean;
  close(): Promise<void>;
}> {
  let release: () => void;
  try { release = acquireSyncLock(dirname(socketPath)); }
  catch (error) {
    if (!(error instanceof Error) || error.message !== 'another live process owns the sync ownership lock') {
      throw error;
    }
    await focusExisting(socketPath);
    return { primary: false, close: async () => {} };
  }
  const server = createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url !== '/focus') {
      response.writeHead(404).end();
      return;
    }
    try { await focus(); response.end('focused'); }
    catch { response.writeHead(503).end('desktop window unavailable'); }
  });
  try {
    try {
      const stale = lstatSync(socketPath);
      if (!stale.isSocket() || stale.uid !== process.getuid!()) throw new Error('unsafe desktop socket');
      unlinkSync(socketPath);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(socketPath, resolve);
    });
    chmodSync(socketPath, 0o600);
    let closed = false;
    return { primary: true, close: async () => {
      if (closed) return;
      closed = true;
      try {
        await new Promise<void>((resolve, reject) => {
          server.close(error => error ? reject(error) : resolve());
        });
      } finally { release(); }
    } };
  } catch (error) { release(); throw error; }
}
