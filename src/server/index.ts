import { randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { ArchitectureModel } from "../core/architecture/types";
import type { LivePreview, PreviewState } from "../core/previews/types";
import { insidePath } from "../core/platform";
import { CockpitError } from "../core/variations/service";
import type { AgentTool } from "../agents/contract/types";
import { handleMcp } from "./mcp";

export interface PreviewApi {
  all(): PreviewState[];
  request(ids: string[], context?: string, viewport?: string): void;
  retry(id: string, context?: string, viewport?: string): void;
  imagePath(name: string): string | null;
  live?(id: string, context?: string): Promise<LivePreview>;
  liveSite?(): Promise<LivePreview>;
  stopLive?(): void;
}

export interface ServerOptions {
  projectName: string;
  loadArchitecture: () => ArchitectureModel;
  previews?: PreviewApi;
  warning?: () => string | undefined;
  design?: {
    snapshot(withArchitecture?: boolean): { design: unknown; previews: PreviewState[]; warning?: string; architecture?: ArchitectureModel; chat?: unknown; designSystem?: unknown };
    action(name: string, body: Record<string, unknown>): unknown | Promise<unknown>;
    chat?(body: Record<string, unknown>): Promise<unknown>;
    stopChat?(): Promise<unknown>;
    continueChat?(): Promise<unknown> | unknown;
    unqueueChat?(id: string): Promise<unknown> | unknown;
    setSelection?(id: string | null): void;
    setCanvasView?(view: "app" | "site" | "design-system"): void;
    call?(name: string, args: Record<string, unknown>): Promise<unknown>;
    operations?(): AgentTool[];
    iconPath?(file: string): string | null;
  };
  uiDir: string;
  port?: number;
  token?: string;
  mcpToken?: string;
  allowedOrigins?: string[];
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

function sameToken(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

async function body(req: http.IncomingMessage) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 1_000_000) throw new Error("Request too large");
  }
  return data ? JSON.parse(data) : {};
}

export async function startServer(options: ServerOptions) {
  const token = options.token ?? randomBytes(24).toString("hex");
  const mcpToken = options.mcpToken ?? randomBytes(24).toString("hex");
  let model = options.loadArchitecture();
  const uiRoot = path.resolve(options.uiDir);
  const clients = new Set<http.ServerResponse>();

  const server = http.createServer(async (req, res) => {
    const port = (server.address() as AddressInfo).port;
    const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    const origins = [...hosts.map((h) => `http://${h}`), ...(options.allowedOrigins ?? [])];
    const json = (status: number, payload: unknown) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(payload));
    };

    if (!hosts.includes(req.headers.host ?? "")) return json(403, { error: "Forbidden host" });
    if (req.headers.origin && !origins.includes(req.headers.origin)) return json(403, { error: "Forbidden origin" });

    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (url.pathname === "/mcp") {
      const auth = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
      if (!sameToken(auth, mcpToken)) return json(401, { error: "Unauthorized" });
      if (!options.design?.operations) return json(404, { error: "Not found" });
      try {
        const parsed = req.method === "POST" || req.method === "DELETE" ? await body(req) : undefined;
        await handleMcp(req, res, options.design.operations(), parsed);
      } catch (error) {
        if (!res.headersSent) json(500, { error: error instanceof Error ? error.message : String(error) });
      }
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      const queryToken = url.pathname === "/api/events" || url.pathname.startsWith("/api/images/") || url.pathname.startsWith("/api/icons/") ? url.searchParams.get("token") : null;
      const auth = req.headers.authorization?.replace(/^Bearer /, "") ?? queryToken ?? "";
      const ops = url.pathname === "/api/ops";
      if (!sameToken(auth, ops ? mcpToken : token)) return json(401, { error: "Unauthorized" });
      try {
        const route = `${req.method} ${url.pathname}`;
        if (route === "GET /api/ops" && options.design?.operations) {
          return json(200, { operations: options.design.operations().map(({ name, description, parameters }) => ({ name, description, parameters })) });
        }
        if (route === "POST /api/ops" && options.design?.call) {
          const payload = await body(req);
          return json(200, { result: await options.design.call(String(payload.name ?? ""), payload.arguments && typeof payload.arguments === "object" ? payload.arguments : {}) });
        }
        if (route === "POST /api/selection" && options.design?.setSelection) {
          const payload = await body(req);
          options.design.setSelection(payload.id == null ? null : String(payload.id));
          return json(200, { ok: true });
        }
        if (route === "POST /api/view" && options.design?.setCanvasView) {
          const payload = await body(req);
          options.design.setCanvasView(payload.view === "design-system" || payload.view === "site" ? payload.view : "app");
          return json(200, { ok: true, previews: options.previews?.all() ?? [] });
        }
        if (route === "GET /api/project") {
          return json(200, { name: options.projectName, architecture: model, previews: options.previews?.all() ?? [], warning: options.warning?.(), ...options.design?.snapshot(true) });
        }
        if (route === "POST /api/architecture/refresh") {
          model = options.loadArchitecture();
          return json(200, { architecture: model, previews: options.previews?.all() ?? [], warning: options.warning?.(), ...options.design?.snapshot() });
        }
        if (route === "POST /api/chat" && options.design?.chat) {
          await options.design.chat(await body(req));
          return json(200, options.design.snapshot(true));
        }
        if (route === "POST /api/chat/stop" && options.design?.stopChat) {
          await options.design.stopChat();
          return json(200, options.design.snapshot(true));
        }
        if (route === "POST /api/chat/continue" && options.design?.continueChat) {
          await options.design.continueChat();
          return json(200, options.design.snapshot(true));
        }
        if (route === "POST /api/chat/unqueue" && options.design?.unqueueChat) {
          const payload = await body(req);
          await options.design.unqueueChat(String(payload.id ?? ""));
          return json(200, options.design.snapshot(true));
        }
        if (req.method === "POST" && url.pathname.startsWith("/api/design/") && options.design) {
          const result = await options.design.action(url.pathname.slice("/api/design/".length), await body(req));
          if (result === null) return json(404, { error: "Not found" });
          return json(200, { result, ...options.design.snapshot() });
        }
        if (route === "POST /api/previews") {
          const { ids, context, viewport } = await body(req);
          options.previews?.request(Array.isArray(ids) ? ids.map(String) : [], context ? String(context) : "isolated", viewport ? String(viewport) : undefined);
          return json(200, { previews: options.previews?.all() ?? [] });
        }
        if (route === "POST /api/previews/retry") {
          const { id, context, viewport } = await body(req);
          options.previews?.retry(String(id), context ? String(context) : "isolated", viewport ? String(viewport) : undefined);
          return json(200, { previews: options.previews?.all() ?? [] });
        }
        if (route === "POST /api/previews/live") {
          const { id, context } = await body(req);
          if (!options.previews?.live) return json(404, { error: "Not found" });
          return json(200, await options.previews.live(String(id), context ? String(context) : "isolated"));
        }
        if (route === "POST /api/site/live") {
          if (!options.previews?.liveSite) return json(404, { error: "Not found" });
          return json(200, await options.previews.liveSite());
        }
        if (route === "POST /api/previews/live/stop") {
          options.previews?.stopLive?.();
          return json(200, { ok: true });
        }
        if (route === "GET /api/events") {
          res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
          res.write(": connected\n\n");
          clients.add(res);
          req.on("close", () => clients.delete(res));
          return;
        }
        if (req.method === "GET" && url.pathname.startsWith("/api/images/")) {
          const file = options.previews?.imagePath(url.pathname.slice("/api/images/".length));
          if (!file || !fs.existsSync(file)) return json(404, { error: "Not found" });
          res.writeHead(200, { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" });
          fs.createReadStream(file).pipe(res);
          return;
        }
        if (req.method === "GET" && url.pathname.startsWith("/api/icons/")) {
          const file = options.design?.iconPath?.(decodeURIComponent(url.pathname.slice("/api/icons/".length)));
          if (!file || !fs.existsSync(file)) return json(404, { error: "Not found" });
          res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "private, max-age=60" });
          fs.createReadStream(file).pipe(res);
          return;
        }
        return json(404, { error: "Not found" });
      } catch (error) {
        const code = error instanceof CockpitError ? error.code : undefined;
        return json(code ? 409 : 500, { error: error instanceof Error ? error.message : String(error), code, files: (error as { files?: string[] }).files });
      }
    }

    if (req.method !== "GET") return json(405, { error: "Method not allowed" });
    let file = path.resolve(uiRoot, "." + decodeURIComponent(url.pathname));
    if (!insidePath(uiRoot, file) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(uiRoot, "index.html");
    if (!fs.existsSync(file)) return json(404, { error: "The cockpit UI has not been built." });
    res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream", "referrer-policy": "no-referrer" });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, "127.0.0.1", resolve);
  });
  const port = (server.address() as AddressInfo).port;
  return {
    port,
    token,
    mcpToken,
    url: `http://127.0.0.1:${port}/#token=${token}`,
    emit(event: string, data: unknown) {
      for (const c of clients) c.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}
