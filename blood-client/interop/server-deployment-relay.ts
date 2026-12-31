// Fixture-only: the caller pins origin, exact object path and GET/PUT before entry.
export async function relayObject(incoming: Request, target: string, headers: Headers,
  upstream: typeof fetch = fetch): Promise<Response> {
  const response = await upstream(target, {
    method: incoming.method, headers, redirect: 'error',
    body: incoming.method === 'PUT' ? incoming.body : undefined,
    duplex: 'half',
  } as RequestInit);
  return new Response(response.body, { status: response.status, headers: response.headers });
}
