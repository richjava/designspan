import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { initProject } from "../src/core/config";
import { startServer } from "../src/server";

describe("server", () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  let loads = 0;
  const base = () => `http://127.0.0.1:${server.port}`;
  const auth = () => ({ authorization: `Bearer ${server.token}` });

  beforeAll(async () => {
    server = await startServer({
      projectName: "demo",
      uiDir: os.tmpdir(),
      loadArchitecture: () => ({ rootId: "app", nodes: {}, warnings: [String(++loads)] }),
    });
  });
  afterAll(() => server.close());

  it("requires the session token", async () => {
    expect((await fetch(`${base()}/api/project`)).status).toBe(401);
    const res = await fetch(`${base()}/api/project`, { headers: auth() });
    expect((await res.json()).name).toBe("demo");
  });

  it("rejects foreign origins", async () => {
    const res = await fetch(`${base()}/api/project`, { headers: { ...auth(), origin: "https://evil.example" } });
    expect(res.status).toBe(403);
  });

  it("refreshes the architecture", async () => {
    const res = await fetch(`${base()}/api/architecture/refresh`, { method: "POST", headers: auth() });
    expect((await res.json()).architecture.warnings).toEqual(["2"]);
  });
});

it("serves host icon files with the session token", async () => {
  const icon = path.join(os.tmpdir(), `cockpit-icon-${process.pid}.svg`);
  fs.writeFileSync(icon, "<svg xmlns='http://www.w3.org/2000/svg'></svg>");
  const server = await startServer({
    projectName: "demo",
    uiDir: os.tmpdir(),
    loadArchitecture: () => ({ rootId: "app", nodes: {}, warnings: [] }),
    design: {
      snapshot: () => ({ design: {}, previews: [] }),
      action: () => null,
      iconPath: (file) => (file === "icons/check.svg" ? icon : null),
    },
  });
  const base = `http://127.0.0.1:${server.port}`;
  try {
    expect((await fetch(`${base}/api/icons/${encodeURIComponent("icons/check.svg")}`)).status).toBe(401);
    const res = await fetch(`${base}/api/icons/${encodeURIComponent("icons/check.svg")}?token=${server.token}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect((await fetch(`${base}/api/icons/${encodeURIComponent("icons/missing.svg")}?token=${server.token}`)).status).toBe(404);
  } finally {
    await server.close();
    fs.rmSync(icon);
  }
});

it("serves previews and streams events", async () => {
  const requested: string[] = [];
  const image = path.join(os.tmpdir(), `cockpit-${process.pid}.png`);
  fs.writeFileSync(image, "png");
  const server = await startServer({
    projectName: "demo",
    uiDir: os.tmpdir(),
    loadArchitecture: () => ({ rootId: "app", nodes: {}, warnings: [] }),
    previews: { all: () => [], request: (ids) => requested.push(...ids), retry: () => {}, imagePath: (n) => (n === "a.png" ? image : null) },
  });
  const base = `http://127.0.0.1:${server.port}`;
  try {
    const res = await fetch(`${base}/api/previews`, { method: "POST", headers: { authorization: `Bearer ${server.token}` }, body: JSON.stringify({ ids: ["page:/"] }) });
    expect(res.status).toBe(200);
    expect(requested).toEqual(["page:/"]);
    expect((await fetch(`${base}/api/images/a.png?token=${server.token}`)).headers.get("content-type")).toBe("image/png");
    expect((await fetch(`${base}/api/project?token=${server.token}`)).status).toBe(401);

    const stream = await fetch(`${base}/api/events?token=${server.token}`);
    const reader = stream.body!.getReader();
    await reader.read();
    server.emit("preview", { nodeId: "page:/" });
    expect(new TextDecoder().decode((await reader.read()).value)).toContain("event: preview");
    await reader.cancel();
  } finally {
    await server.close();
    fs.rmSync(image);
  }
});

it("initialises a project once", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-"));
  expect(initProject(dir, "nextjs").created).toBe(true);
  expect(initProject(dir, "nextjs").created).toBe(false);
  expect(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")).toContain(".cockpit/AGENTS.md");
  expect(fs.readFileSync(path.join(dir, ".cockpit/AGENTS.md"), "utf8")).toContain("get_context");
  fs.rmSync(dir, { recursive: true });
});

it("returns the live Site URL and records the Site view", async () => {
  const views: string[] = [];
  const server = await startServer({
    projectName: "demo",
    uiDir: os.tmpdir(),
    loadArchitecture: () => ({ rootId: "app", nodes: {}, warnings: [] }),
    previews: {
      all: () => [],
      request: () => {},
      retry: () => {},
      imagePath: () => null,
      liveSite: async () => ({ url: "http://127.0.0.1:3999/", revision: "r" }),
    },
    design: {
      snapshot: () => ({ design: {}, previews: [] }),
      action: () => null,
      setCanvasView: (view) => {
        views.push(view);
      },
    },
  });
  const base = `http://127.0.0.1:${server.port}`;
  const auth = { authorization: `Bearer ${server.token}`, "content-type": "application/json" };
  try {
    const live = await fetch(`${base}/api/site/live`, { method: "POST", headers: auth });
    expect(await live.json()).toEqual({ url: "http://127.0.0.1:3999/", revision: "r" });
    const view = await fetch(`${base}/api/view`, { method: "POST", headers: auth, body: JSON.stringify({ view: "site" }) });
    expect(await view.json()).toEqual({ ok: true, previews: [] });
    expect(views).toEqual(["site"]);
  } finally {
    await server.close();
  }
});

it("exposes agent operations to external callers with the MCP token", async () => {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const server = await startServer({
    projectName: "demo",
    uiDir: os.tmpdir(),
    loadArchitecture: () => ({ rootId: "app", nodes: {}, warnings: [] }),
    design: {
      snapshot: () => ({ design: {}, previews: [] }),
      action: () => null,
      call: async (name, args) => {
        calls.push({ name, args });
        return { mode: "external", scope: { id: "card" } };
      },
      operations: () => [{ name: "get_context", description: "Return context", parameters: { message: { type: "string", optional: true } }, execute: async () => ({}) }],
    },
  });
  const base = `http://127.0.0.1:${server.port}`;
  try {
    expect((await fetch(`${base}/api/ops`, { method: "POST", headers: { authorization: `Bearer ${server.token}` }, body: JSON.stringify({ name: "get_context" }) })).status).toBe(401);
    const listed = await fetch(`${base}/api/ops`, { headers: { authorization: `Bearer ${server.mcpToken}` } });
    expect((await listed.json()).operations[0].name).toBe("get_context");
    const called = await fetch(`${base}/api/ops`, { method: "POST", headers: { authorization: `Bearer ${server.mcpToken}`, "content-type": "application/json" }, body: JSON.stringify({ name: "get_context", arguments: { message: "Show options" } }) });
    expect((await called.json()).result.scope.id).toBe("card");
    expect(calls).toEqual([{ name: "get_context", args: { message: "Show options" } }]);

    const mcp = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { authorization: `Bearer ${server.mcpToken}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } } }),
    });
    expect(mcp.status).toBe(200);
    const listedTools = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { authorization: `Bearer ${server.mcpToken}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    });
    const toolsBody = await listedTools.text();
    expect(toolsBody).toContain("get_context");
  } finally {
    await server.close();
  }
});
