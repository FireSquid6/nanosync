import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { relayObject } from './server-deployment-relay.ts';

test('object relay passes streams without collecting and preserves wire headers', async () => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const incoming = new Request('https://localhost/v1/objects/chunk/fixture', {
    method: 'PUT', body: new ReadableStream({ async pull(controller) {
      await gate;
      controller.enqueue(new Uint8Array([1, 2, 3]));
      controller.close();
    } }),
    headers: { 'content-length': '3', 'x-nanosync-protocol-version': '1',
      'x-nanosync-object-format-version': '1', 'x-nanosync-ciphertext-sha256': 'fixture',
      'idempotency-key': 'fixture', authorization: 'Bearer fixture' },
  });
  incoming.arrayBuffer = () => { throw Error('request collection forbidden'); };
  const response = new Response(new ReadableStream({ async pull(controller) {
    await gate;
    controller.enqueue(new Uint8Array([4, 5, 6]));
    controller.close();
  } }), { status: 201, headers: { 'content-length': '3', 'content-type': 'application/octet-stream',
    'cache-control': 'no-store', 'x-nanosync-object-format-version': '1' } });
  response.arrayBuffer = () => { throw Error('response collection forbidden'); };
  const upstream = (async (target, init) => {
    assert.equal(target, 'http://127.0.0.1:1234/v1/objects/chunk/fixture');
    assert.equal(init!.body, incoming.body);
    assert.equal(init!.redirect, 'error');
    assert.deepEqual([...new Headers(init!.headers)], [...incoming.headers]);
    return response;
  }) as typeof fetch;
  const relayed = await relayObject(incoming,
    'http://127.0.0.1:1234/v1/objects/chunk/fixture', incoming.headers, upstream);
  assert.equal(relayed.status, 201);
  assert.deepEqual([...relayed.headers], [...response.headers]);
  // Relay has returned while both streams remain gated; only endpoints collect.
  release!();
  assert.deepEqual(new Uint8Array(await relayed.arrayBuffer()), new Uint8Array([4, 5, 6]));
  assert.deepEqual(new Uint8Array(await Request.prototype.arrayBuffer.call(incoming)),
    new Uint8Array([1, 2, 3]));
});
