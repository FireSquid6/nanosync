import { BrowserAdministration, browserSecurityHeaders, type AdminAssets } from "./browser-admin.ts";
import type { OwnerOperations } from "./owner-operations.ts";
import {
  CHUNK_SIZE, MAX_IDEMPOTENCY_KEY_LENGTH, MAX_JSON_METADATA_BYTES, MAX_PAGE_SIZE, MAX_PARENTS,
  MAX_PRESENCE_QUERY, MAX_REFERENCES_PER_REVISION, OBJECT_FORMAT_VERSION, OBJECT_TYPES,
  PROTOCOL_VERSION, REVISION_FORMAT_VERSION, parseDeviceId, parsePrincipalId, parseVaultId,
} from "@nanosync/protocol";
import { BootstrapRepository, ObjectCatalogRepository, RevisionRepository, RevisionRepositoryError, VaultRepository } from "@nanosync/server-metadata";
import type { Filesystem } from "@nanosync/server-object-storage";
import { createServerConfig, type ServerConfig } from "./config.ts";
import { ApiError, errorResponse, json } from "./http.ts";
import { handleObjectRoute } from "./object-routes.ts";
import { ObjectService, type AuthorizationContext } from "./object-service.ts";
import { handleRevisionRoute } from "./revision-routes.ts";
import { RevisionService } from "./revision-service.ts";
import { BootstrapService } from "./bootstrap-service.ts";
import { readBootstrapComplete, readBootstrapInitialize } from "./bootstrap-routes.ts";
import { Argon2idPasswordHasher, type PasswordHasher } from "./password-hasher.ts";
import { AuthenticationService } from "./auth-service.ts";
import { handleAuthRoute } from "./auth-routes.ts";
import { adminMaintenanceRoutes } from "./admin-maintenance-routes.ts";
import type { ServerMaintenance } from "./maintenance.ts";
import { handleVaultRoute } from "./vault-routes.ts";
import { JobCoordinator, handleJobRoute } from "./jobs.ts";
export * from "./jobs.ts";

export * from "./config.ts";
export * from "./http.ts";
export * from "./object-service.ts";
export * from "./revision-service.ts";
export * from "./bootstrap-service.ts";
export * from "./password-hasher.ts";
export * from "./auth-service.ts";
export * from "./maintenance.ts";

export interface RawAuthorizationContext { principalId: unknown; deviceId: unknown; vaultId: unknown; }
export type Authorize = (request: Request) => Promise<RawAuthorizationContext>;
export type AuthorizeBootstrap = (request: Request) => Promise<boolean>;
export interface ServerDependencies {
  owner?: OwnerOperations;
  adminAssets?: AdminAssets;
  /** Runtime peer address only, never a forwarding header. */
  peerAddress?: (request: Request) => string | null;
  filesystem: Filesystem;
  catalog: ObjectCatalogRepository;
  revisions: RevisionRepository;
  authorize?: Authorize;
  authentication?: AuthenticationService;
  maintenance?: ServerMaintenance;
  bootstrap?: BootstrapRepository;
  vaults?: VaultRepository;
  authorizeBootstrap?: AuthorizeBootstrap;
  passwordHasher?: PasswordHasher;
  config?: ServerConfig;
  clock?: () => number;
}

export function createServerHandler(dependencies: ServerDependencies): (request: Request) => Promise<Response> {
  if (dependencies.authentication && dependencies.authorize) throw new TypeError("Configure concrete authentication or an injected test authorizer, not both");
  const config = dependencies.config ?? createServerConfig();
  if (config.webUi && (!dependencies.authentication || !dependencies.owner)) throw new TypeError("webUi requires authentication and owner operations");
  const browser = config.webUi ? new BrowserAdministration(config, dependencies.authentication!, dependencies.owner!, dependencies.clock ?? Date.now, dependencies.adminAssets) : null;
  const service = new ObjectService({ filesystem: dependencies.filesystem, catalog: dependencies.catalog, maximumObjectSize: config.maximumObjectSize, clock: dependencies.clock });
  const jobs = new JobCoordinator(dependencies.clock);
  const revisionService = new RevisionService({ filesystem: dependencies.filesystem, revisions: dependencies.revisions, clock: dependencies.clock });
  const bootstrapService = dependencies.bootstrap ? new BootstrapService(dependencies.bootstrap, dependencies.filesystem, dependencies.passwordHasher ?? new Argon2idPasswordHasher(), dependencies.clock) : null;
  const maintenanceRoute = dependencies.authentication && dependencies.maintenance
    ? adminMaintenanceRoutes(dependencies.authentication, dependencies.maintenance, dependencies.clock ?? Date.now) : null;
  return async (request: Request): Promise<Response> => {
    try {
      const url = new URL(request.url); const pathname = url.pathname;
      const trustedProxy = config.trustedProxyAddresses.includes(dependencies.peerAddress?.(request) ?? "");
      if (pathname === "/admin" || pathname.startsWith("/admin/")) {
        if (!browser) throw new ApiError(404, "NOT_FOUND", "Route not found");
        return await browser.handle(request, trustedProxy);
      }
      if (pathname === "/v1/capabilities") {
        if (request.method !== "GET") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "GET" });
        return json({
          webAdministration: (() => {
            if (!browser) return { enabled: false };
            // Never derive a published link from Host or forwarding headers.
            const origin = config.externalOrigin;
            return origin ? { enabled: true, url: `${origin}/admin` } : { enabled: true };
          })(),
          protocolVersions: [PROTOCOL_VERSION], revisionFormatVersions: [REVISION_FORMAT_VERSION], objectFormatVersions: [OBJECT_FORMAT_VERSION], objectTypes: [...OBJECT_TYPES],
          limits: {
            maximumObjectCiphertextBytes: config.maximumObjectSize, maximumReferencesPerRevision: MAX_REFERENCES_PER_REVISION,
            maximumParents: MAX_PARENTS, maximumPresenceQuery: MAX_PRESENCE_QUERY, maximumPageSize: MAX_PAGE_SIZE,
            maximumJsonMetadataBytes: MAX_JSON_METADATA_BYTES, maximumIdempotencyKeyLength: MAX_IDEMPOTENCY_KEY_LENGTH, chunkSizeBytes: CHUNK_SIZE,
          },
        });
      }
      if (pathname === "/v1/health") {
        if (request.method !== "GET") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "GET" });
        try { dependencies.catalog.ping(); await dependencies.filesystem.existsBatch([]); }
        catch { throw new ApiError(503, "UNAVAILABLE", "Service is not ready"); }
        return json({ protocolVersion: PROTOCOL_VERSION, status: "ok" });
      }
      if (pathname === "/v1/vaults" || /^\/v1\/vaults\/[^/]+\/rename$/.test(pathname)) {
        if (!dependencies.authentication || !dependencies.vaults) throw new ApiError(503, "UNAVAILABLE", "Vault service is unavailable");
        return await handleVaultRoute(request, pathname, dependencies.authentication, dependencies.vaults);
      }
      if (pathname === "/v1/bootstrap/status") {
        if (request.method !== "GET") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "GET" });
        if (!bootstrapService) throw new ApiError(503, "UNAVAILABLE", "Bootstrap service is unavailable");
        return bootstrapService.status();
      }
      if (["/v1/admin/storage", "/v1/admin/retention/dry-run", "/v1/admin/gc/dry-run", "/v1/admin/integrity/scan", "/v1/admin/diagnostics"].includes(pathname)) {
        if (!maintenanceRoute) throw new ApiError(503, "UNAVAILABLE", "Maintenance service is unavailable");
        return await maintenanceRoute(request, pathname, url.search);
      }
      if (pathname.startsWith("/v1/auth/") || pathname.startsWith("/v1/admin/") || pathname === "/v1/recovery-wrap") {
        if (!dependencies.authentication) throw new ApiError(503, "UNAVAILABLE", "Authentication service is unavailable");
        return await handleAuthRoute(request, pathname, dependencies.authentication, dependencies.authorizeBootstrap);
      }
      if (pathname === "/v1/bootstrap/initialize") {
        if (request.method !== "POST") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "POST" });
        await bootstrapAuthorize(dependencies.authorizeBootstrap, request);
        if (!bootstrapService) throw new ApiError(503, "UNAVAILABLE", "Bootstrap service is unavailable");
        return await readBootstrapInitialize(request, bootstrapService);
      }
      if (pathname === "/v1/bootstrap/complete") {
        if (request.method !== "POST") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "POST" });
        await bootstrapAuthorize(dependencies.authorizeBootstrap, request);
        if (!bootstrapService) throw new ApiError(503, "UNAVAILABLE", "Bootstrap service is unavailable");
        return await readBootstrapComplete(request, bootstrapService);
      }
      const bootstrapObject = /^\/v1\/bootstrap\/objects\/([^/]+)\/([^/]+)$/.exec(pathname);
      if (bootstrapObject) {
        if (request.method !== "PUT") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "PUT" });
        await bootstrapAuthorize(dependencies.authorizeBootstrap, request);
        if (!bootstrapService) throw new ApiError(503, "UNAVAILABLE", "Bootstrap service is unavailable");
        return handleObjectRoute(request, `/v1/objects/${bootstrapObject[1]}/${bootstrapObject[2]}`, bootstrapService.context(), service);
      }
      if (pathname === "/v1/jobs" || pathname.startsWith("/v1/jobs/")) {
        const context = await authorizeRequest(dependencies, request);
        return await handleJobRoute(request, pathname, context, jobs);
      }
      if (pathname === "/v1/objects" || pathname.startsWith("/v1/objects/")) {
        const context = await authorizeRequest(dependencies, request);
        return await handleObjectRoute(request, pathname, context, service);
      }
      if (pathname === "/v1/head" || pathname.startsWith("/v1/head/") || pathname === "/v1/revisions" || pathname.startsWith("/v1/revisions/")) {
        let context = await authorizeRequest(dependencies, request);
        const sequence = request.headers.get("x-nanosync-wait-sequence");
        if (pathname === "/v1/head" && request.method === "GET" && sequence !== null) {
          await revisionService.waitForChange(context, sequence, request.signal);
          // A device may have been revoked while this request was parked.
          context = await authorizeRequest(dependencies, request);
        }
        return await handleRevisionRoute(request, pathname, context, revisionService);
      }
      throw new ApiError(404, "NOT_FOUND", "Route not found");
    } catch (error) {
      const response = errorResponse(error);
      if (new URL(request.url).pathname.startsWith('/admin')) {
        response.headers.set('cache-control', 'no-store');
        for (const [key, value] of Object.entries(browserSecurityHeaders)) response.headers.set(key, value);
      }
      return response;
    }
  };
}

async function authorizeRequest(dependencies: ServerDependencies, request: Request): Promise<AuthorizationContext> {
  if (dependencies.authentication) {
    const identity = dependencies.authentication.authorize(request);
    let vaultId;
    try { vaultId = parseVaultId(request.headers.get("x-nanosync-vault-id") ?? identity.vaultId); }
    catch { throw new ApiError(400, "MALFORMED_REQUEST", "An explicit vault ID is required"); }
    if (!dependencies.revisions) throw new ApiError(503, "UNAVAILABLE", "Vault service is unavailable");
    try { dependencies.revisions.requireVault(vaultId); }
    catch (error) {
      if (error instanceof RevisionRepositoryError && error.code === "VAULT_DELETED") throw new ApiError(410, "VAULT_DELETED", "Vault is permanently deleted");
      throw new ApiError(403, "FORBIDDEN", "Vault is unavailable");
    }
    return { principalId: identity.principalId, deviceId: identity.deviceId, vaultId };
  }
  return authorize(dependencies.authorize, request);
}

async function bootstrapAuthorize(authorizer: AuthorizeBootstrap | undefined, request: Request): Promise<void> {
  if (typeof authorizer !== "function") throw new ApiError(401, "UNAUTHORIZED", "Bootstrap authorization is required");
  try { if (await authorizer(request) !== true) throw new Error(); }
  catch { throw new ApiError(401, "UNAUTHORIZED", "Bootstrap authorization is required"); }
}

async function authorize(authorizer: Authorize | undefined, request: Request): Promise<AuthorizationContext> {
  if (typeof authorizer !== "function") throw new ApiError(401, "UNAUTHORIZED", "Authorization is required");
  try {
    const raw = await authorizer(request);
    return {
      principalId: parsePrincipalId(raw?.principalId, "authorization.principalId"),
      deviceId: parseDeviceId(raw?.deviceId, "authorization.deviceId"),
      vaultId: parseVaultId(raw?.vaultId, "authorization.vaultId"),
    };
  } catch { throw new ApiError(401, "UNAUTHORIZED", "Authorization is required"); }
}

export function startServer(dependencies: ServerDependencies): ReturnType<typeof Bun.serve> {
  const config = dependencies.config ?? createServerConfig();
  let server: ReturnType<typeof Bun.serve>;
  const handler = createServerHandler({ ...dependencies, config, peerAddress: request => server.requestIP(request)?.address ?? null });
  server = Bun.serve({ hostname: config.hostname, port: config.port, fetch(request, runtime) {
    if (request.headers.has("x-nanosync-wait-sequence") && new URL(request.url).pathname === "/v1/head") runtime.timeout(request, 25);
    return handler(request);
  } });
  return server;
}
export * from "./owner-operations.ts";

export * from "./browser-admin.ts";
