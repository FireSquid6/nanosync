import { Electroview } from 'electrobun/view';
import type { DesktopRPC, DesktopBridge, DaemonCall, DaemonResult } from './rpc.ts';

export function createBridge(): DesktopBridge {
  const rpc = Electroview.defineRPC<DesktopRPC>({ maxRequestTime: 300_000, handlers: {
    messages: { scheduleChanged: () => { window.dispatchEvent(new Event('scheduleChanged')); } },
  } });
  new Electroview({ rpc });
  return {
    async request(method, params) {
      const reply = await rpc.request.daemon({ method, params } as DaemonCall);
      if (!reply.ok) throw Object.assign(new Error(reply.message), { code: reply.code });
      return reply.result as DaemonResult<typeof method>;
    },
    pickFolder: () => rpc.request.pickFolder({}),
    openFolder: params => rpc.request.openFolder(params),
    openExternal: params => rpc.request.openExternal(params),
    quickSetup: () => rpc.request.quickSetup({}),
  };
}
