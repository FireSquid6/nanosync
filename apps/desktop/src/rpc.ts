import type { DaemonMethod, DaemonParams, DaemonResult } from '../../../packages/cli/src/daemon-rpc.ts';

export type { DaemonMethod, DaemonParams, DaemonResult };
export type QuickSetupResult = { ready: boolean; foregroundCommand?: string };
export type BridgeResult<T> = { ok: true; result: T } | { ok: false; code: string; message: string };
export type DaemonCall = { [M in DaemonMethod]: { method: M; params: DaemonParams<M> } }[DaemonMethod];
export type DesktopRPC = {
  bun: {
    requests: {
      daemon: { params: DaemonCall; response: BridgeResult<DaemonResult<DaemonMethod>> };
      pickFolder: { params: {}; response: string | null };
      openFolder: { params: { path: string }; response: boolean };
      openExternal: { params: { url: string }; response: boolean };
      quickSetup: { params: {}; response: QuickSetupResult };
    };
    messages: {};
  };
  webview: { requests: {}; messages: { scheduleChanged: {} } };
};

export interface DesktopBridge {
  request<M extends DaemonMethod>(method: M, params: DaemonParams<M>): Promise<DaemonResult<M>>;
  pickFolder(): Promise<string | null>;
  openFolder(params: { path: string }): Promise<boolean>;
  openExternal(params: { url: string }): Promise<boolean>;
  quickSetup(): Promise<QuickSetupResult>;
}
