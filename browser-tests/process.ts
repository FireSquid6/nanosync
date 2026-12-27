export const executable = process.env.NANOSYNC_TEST_BINARY
  ? [process.env.NANOSYNC_TEST_BINARY]
  : [process.execPath, 'packages/cli/src/main.ts'];

export async function startProcess(args: string[], marker: string) {
  const child = Bun.spawn([...executable, ...args, '--json', '--non-interactive'], {
    env: process.env, stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  let stdout = '', stderr = '', settled = false;
  async function drain(stream: ReadableStream<Uint8Array>, channel: 'stdout' | 'stderr') {
    const decoder = new TextDecoder(), reader = stream.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        if (channel === 'stdout') stdout += text;
        else stderr += text;
        if (!settled && (stdout.includes(marker) || stderr.includes(marker))) {
          settled = true;
          ready.resolve();
        }
      }
    } finally { reader.releaseLock(); }
  }
  const output = Promise.all([drain(child.stdout, 'stdout'), drain(child.stderr, 'stderr')]);
  void Promise.all([child.exited, output]).then(([code]) => {
    if (!settled) ready.reject(new Error(`Process exited ${code} before ${marker}: ${stdout}${stderr}`));
  }).catch(error => ready.reject(error));
  try { await ready.promise; }
  catch (error) { child.kill(); await child.exited; throw error; }
  return {
    async stop() {
      if (child.exitCode === null) child.kill('SIGTERM');
      await child.exited;
      await output;
    },
  };
}
