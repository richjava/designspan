// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { expect, test, vi } from "vitest";

HTMLElement.prototype.showPopover = function () {};
HTMLElement.prototype.hidePopover = function () {};
Element.prototype.getAnimations = () => [];
Element.prototype.scrollIntoView = function () {};
Element.prototype.checkVisibility = () => true;
Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
document.elementFromPoint = () => null;
document.elementsFromPoint = () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
document.head.append(Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }));
globalThis.EventSource ??= class {
  addEventListener() {}
  close() {}
} as never;
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
globalThis.CSS ??= { escape: (value: string) => String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&") } as typeof CSS;
CSS.escape ??= (value) => String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");

test("the cockpit shell exposes named controls and selects nodes", async () => {
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ name: "demo", architecture, previews: [{ nodeId: "page:/", status: "failed", reason: "Nope", revision: "r" }] })));
  const { App } = await import("../src/ui/app/App");
  const agent = createAgent();
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  expect(screen.getAllByRole("img", { name: "Designspan" }).length).toBeGreaterThan(0);
  await screen.findByRole("button", { name: "Retry preview of Home" });
  expect(screen.getByRole("treeitem", { name: "Home, Unavailable" })).toBeTruthy();

  const components = agent.snapshot().filter((e) => !e.offPage && e.component !== "more" && e.component !== "closed");
  for (const entry of components) expect(entry.label, `${entry.component} has no name`).toBeTruthy();
  const labels = components.map((e) => e.label);
  for (const label of ["Theme", "Keyboard shortcuts", "Developer details", "Search nodes", "Navigator", "Collapse navigator", "Refresh navigator", "Collapse chat", "Fit to view", "Retry preview of Home", "Show 3 options", "Constraints", "Default state"]) expect(labels).toContain(label);
  expect(screen.getByRole("button", { name: "Show 3 options" }).querySelector("svg")).toBeNull();
  expect(screen.getByRole("button", { name: "Constraints" }).querySelector("svg[aria-hidden='true']")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Default state" }).querySelector("svg[aria-hidden='true']")).toBeTruthy();

  const theme = await agent.act({ steps: [{ ref: "Theme", action: "press" }] });
  expect(theme.ok, theme.error?.message).toBe(true);
  expect(await screen.findByRole("menuitemradio", { name: "Dark" })).toBeTruthy();
  const dark = await agent.act({ steps: [{ ref: "Dark", action: "press" }] });
  expect(dark.ok, dark.error?.message).toBe(true);

  const opened = await agent.act({ steps: [{ ref: "Keyboard shortcuts", action: "press" }] });
  expect(opened.ok, opened.error?.message).toBe(true);
  expect(await screen.findByRole("dialog", { name: "Keyboard shortcuts" })).toBeTruthy();
  const closed = await agent.act({ steps: [{ ref: "Close", action: "press" }] });
  expect(closed.ok, closed.error?.message).toBe(true);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull());

  const result = await agent.act({ steps: [{ ref: "Navigator", action: "setValue", args: ["Home, Unavailable"] }] });
  expect(result.ok, result.error?.message).toBe(true);
  expect(await screen.findByText(/Scope:/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Home" })).toBeTruthy();
  expect(document.querySelector('.react-flow__node.selected')?.getAttribute("data-id")).toBe("page:/");

  fireEvent.keyDown(document.body, { key: " " });
  expect(await screen.findByRole("region", { name: "Home" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Home" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Home" })).toBeNull());

  fireEvent.keyDown(document.body, { key: "Enter" });
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Design request" }));
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Design request" }), { key: "Escape" });
  expect(document.activeElement).not.toBe(screen.getByRole("textbox", { name: "Design request" }));
});

test("unavailable previews and failed variations offer recovery", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["card"] },
      card: { id: "card", type: "component", name: "Card", parentId: "page:/", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: true } },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "page:/", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "failed", reason: "This request did not finish.", outOfScope: [], designSystem: [], revision: "v", history };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/chat") calls.push(JSON.parse(String(init.body)));
    if (url.startsWith("/api/design/")) calls.push([url.slice(12), JSON.parse(String(init.body))]);
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [{ nodeId: "card", status: "failed", reason: "This component needs a preview harness.", revision: "r" }],
      design: { branch: "main", revision: "r", pending: 0, history, variations: [variation], editing: ["page:/"] },
      chat: { available: true, running: false, messages: [] },
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  expect(await screen.findByText("Working")).toBeTruthy();
  expect(screen.getByRole("treeitem", { name: "Home, Working, 1 variation" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Fix preview of Home › Card" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Fix preview of Home › Card" }));
  await waitFor(() => expect(calls).toContainEqual({ message: "Fix the preview of this.", scope: "card" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry A: Compact" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Discard A: Compact" })[0]!);
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["retry", { id: "v1" }], ["discard", { id: "v1" }]])));
  cleanup();
});

test("variations can be chosen and the design applied", async () => {
  cleanup();
  localStorage.clear();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "page:/", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "candidate", outOfScope: [], designSystem: [], revision: "v", history };
  let design = { branch: "main", revision: "r1", pending: 0, history, variations: [variation], editing: [] };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const action = url.startsWith("/api/design/") ? url.slice(12) : null;
    const body = init.body ? JSON.parse(String(init.body)) : {};
    let result: unknown;
    if (action && action !== "history") calls.push([action, body]);
    if (action === "choose") {
      design = { ...design, revision: "r2", pending: 1, history: { canUndo: true, canRedo: false }, variations: [] };
      result = {};
    }
    if (action === "apply") {
      if (body.includeUncommitted) {
        design = { ...design, revision: "r3", pending: 0, history };
        result = { status: "applied", branch: "main", changes: 1 };
      } else result = { status: "overlap", files: ["app/page.tsx"] };
    }
    return new Response(JSON.stringify({ name: "demo", architecture, previews: [], design, result }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);

  fireEvent.click(await screen.findByRole("button", { name: "Hide 1 variation of Home" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Choose A: Compact" })).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Show 1 variation of Home" }));
  fireEvent.click(await screen.findByRole("button", { name: "Choose A: Compact" }));
  const apply = await screen.findByRole("button", { name: /Commit/ });
  await waitFor(() => expect(apply.textContent).toContain("(1)"));

  fireEvent.click(apply);
  fireEvent.click(await screen.findByRole("button", { name: "Include and commit" }));
  await waitFor(() => expect(calls).toHaveLength(3));
  expect(calls).toEqual([["choose", { id: "v1" }], ["apply", {}], ["apply", { includeUncommitted: true }]]);
  cleanup();
});

test("chat sends a scoped design request", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  let chat = { available: true, running: false, messages: [] as { id: string; role: "user"; text: string }[] };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/chat") {
      calls.push(JSON.parse(String(init.body)));
      chat = { available: true, running: true, messages: [{ id: "1", role: "user", text: "Make the heading shorter" }] };
    }
    return new Response(JSON.stringify({ name: "demo", architecture, previews: [], chat, design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] } }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  const input = await screen.findByRole("textbox", { name: "Design request" });
  fireEvent.change(input, { target: { value: "Make the heading shorter" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(calls).toEqual([{ message: "Make the heading shorter", scope: null, kind: undefined, count: undefined }]));
  expect(await screen.findByText("Make the heading shorter")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
  cleanup();
});

test("show 3 options asks for alternatives of the current scope", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  let chat = { available: true, running: false, messages: [] as { id: string; role: "user"; text: string }[] };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/chat") {
      const body = JSON.parse(String(init.body)) as { message: string };
      calls.push(body);
      chat = { available: true, running: false, messages: [{ id: String(calls.length), role: "user", text: body.message }] };
    }
    return new Response(JSON.stringify({ name: "demo", architecture, previews: [], chat, design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] } }));
  });
  const { App } = await import("../src/ui/app/App");
  const agent = createAgent();
  render(<App />);
  const input = await screen.findByRole("textbox", { name: "Design request" });
  const explore = screen.getByRole("button", { name: "Show 3 options" });
  const hint = () => document.getElementById(explore.getAttribute("aria-describedby") ?? "")?.textContent;
  expect(explore.getAttribute("aria-disabled")).toBe("true");
  expect(hint()).toContain("Select a page or component first");
  expect(screen.getByRole("button", { name: "Constraints" }).getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByRole("button", { name: "Default state" }).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(explore);
  fireEvent.click(screen.getByRole("button", { name: "Constraints" }));
  fireEvent.click(screen.getByRole("button", { name: "Default state" }));
  expect(calls).toEqual([]);
  expect(screen.queryByRole("dialog", { name: "Constraints" })).toBeNull();
  fireEvent.change(input, { target: { value: "Make the cards denser" } });
  expect(screen.getByRole("button", { name: "Constraints" }).getAttribute("aria-disabled")).not.toBe("true");
  expect(screen.getByRole("button", { name: "Default state" }).getAttribute("aria-disabled")).not.toBe("true");
  expect(hint()).toContain("The request should name the page or component");
  fireEvent.click(screen.getByRole("button", { name: "Show 3 options" }));
  await waitFor(() => expect(calls).toEqual([{ message: "Make the cards denser", scope: null, kind: "explore", count: 3 }]));
  const selected = await agent.act({ steps: [{ ref: "Navigator", action: "setValue", args: ["Home"] }] });
  expect(selected.ok, selected.error?.message).toBe(true);
  expect(screen.getByRole("button", { name: "Show 3 options" }).getAttribute("aria-disabled")).not.toBe("true");
  expect(hint()).toContain("Ask for three alternatives of this scope");
  fireEvent.change(input, { target: { value: "" } });
  const empty = await agent.act({ steps: [{ ref: "Show 3 options", action: "press" }] });
  expect(empty.ok, empty.error?.message).toBe(true);
  await waitFor(() => expect(calls).toEqual([
    { message: "Make the cards denser", scope: null, kind: "explore", count: 3 },
    { message: "Show me three options for this.", scope: "page:/", kind: "explore", count: 3 },
  ]));
  fireEvent.change(input, { target: { value: "Make the cards denser" } });
  expect(hint()).toContain("Ask for three alternatives using this request");
  fireEvent.click(screen.getByRole("button", { name: "Show 3 options" }));
  await waitFor(() => expect(calls).toEqual([
    { message: "Make the cards denser", scope: null, kind: "explore", count: 3 },
    { message: "Show me three options for this.", scope: "page:/", kind: "explore", count: 3 },
    { message: "Make the cards denser", scope: "page:/", kind: "explore", count: 3 },
  ]));
  cleanup();
});

test("enlarged previews can switch context and keep the selection", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["stats"] },
      stats: { id: "stats", type: "component", name: "Statistics", parentId: "page:/", children: ["card"] },
      card: { id: "card", type: "component", name: "StatCard", parentId: "stats", children: [] },
    },
  };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/previews") calls.push(JSON.parse(String(init.body)));
    const pageReady = calls.some((call) => (call as { context?: string }).context === "page");
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [
        { nodeId: "card", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
        ...(pageReady ? [{ nodeId: "card", context: "page", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" }] : []),
      ],
      design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
      chat: { available: true, running: false, messages: [] },
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  fireEvent.click(await screen.findByRole("button", { name: "Expand Home › Statistics" }));
  const card = await waitFor(() => {
    const node = document.querySelector('.react-flow__node[data-id="card"]');
    expect(node).toBeTruthy();
    return node!;
  });
  fireEvent.click(screen.getByRole("button", { name: "Collapse Home › Statistics" }));
  await waitFor(() => expect(document.querySelector('.react-flow__node[data-id="card"]')).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Expand Home › Statistics" }));
  await waitFor(() => expect(document.querySelector('.react-flow__node[data-id="card"]')).toBeTruthy());
  const restored = document.querySelector('.react-flow__node[data-id="card"]')!;
  fireEvent.click(restored);
  fireEvent.keyDown(document.body, { key: " " });
  expect(await screen.findByRole("region", { name: "StatCard" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "StatCard" })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Page" }));
  await waitFor(() => expect(calls).toContainEqual({ ids: ["card"], context: "page", viewport: "desktop" }));
  expect(screen.getByRole("button", { name: "StatCard" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Home" })).toBeTruthy();
  const region = screen.getByRole("region", { name: "StatCard" });
  await waitFor(() => expect(region.querySelector('img[alt="Preview of StatCard"]')?.getAttribute("src")).toContain("bbbbbbbbbbbbbbbb.png"));
  cleanup();
});

test("enlarged previews can switch viewport size", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/previews") calls.push(JSON.parse(String(init.body)));
    const mobileReady = calls.some((call) => (call as { viewport?: string }).viewport === "mobile");
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [
        { nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r", viewport: { width: 1280, height: 800 } },
        ...(mobileReady ? [{ nodeId: "page:/", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r", viewport: { width: 390, height: 844 } }] : []),
      ],
      design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
      chat: { available: true, running: false, messages: [] },
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  fireEvent.click(await screen.findByRole("treeitem", { name: "Home" }));
  fireEvent.keyDown(document.body, { key: " " });
  const region = await screen.findByRole("region", { name: "Home" });
  expect(screen.getByText("Viewport 1280 × 800")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Mobile" }));
  await waitFor(() => expect(calls).toContainEqual({ ids: ["page:/"], context: "isolated", viewport: "mobile" }));
  expect(screen.getByText("Viewport 390 × 844")).toBeTruthy();
  await waitFor(() => expect(region.querySelector('img[alt="Preview of Home"]')?.getAttribute("src")).toContain("bbbbbbbbbbbbbbbb.png"));
  cleanup();
});

test("enlarged previews can switch to a live preview", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/previews/live") {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ url: "http://127.0.0.1:3999/", revision: "r" }));
    }
    if (url === "/api/previews/live/stop") return new Response(JSON.stringify({ ok: true }));
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [{ nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
      design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
      chat: { available: true, running: false, messages: [] },
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  fireEvent.click(await screen.findByRole("treeitem", { name: "Home" }));
  fireEvent.keyDown(document.body, { key: " " });
  const region = await screen.findByRole("region", { name: "Home" });
  fireEvent.click(screen.getByRole("radio", { name: "Live" }));
  await waitFor(() => expect(calls).toContainEqual({ id: "page:/", context: "isolated" }));
  await waitFor(() => expect(region.querySelector('iframe[title="Live preview of Home"]')?.getAttribute("src")).toBe("http://127.0.0.1:3999/"));
  fireEvent.click(screen.getByRole("radio", { name: "Capture" }));
  await waitFor(() => expect(region.querySelector("iframe")).toBeNull());
  cleanup();
});

test("enlarge opens the preview between the sidebars", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/", "page:/settings"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
      "page:/settings": { id: "page:/settings", type: "page", name: "Settings", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [
      { nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
      { nodeId: "page:/settings", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" },
    ],
    design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  fireEvent.click(await screen.findByRole("treeitem", { name: "Home" }));
  fireEvent.click(await screen.findByRole("button", { name: "Enlarge Home" }));
  expect(await screen.findByRole("region", { name: "Home" })).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Design request" })).toBeTruthy();
  expect(screen.getByRole("navigation", { name: "Navigator" })).toBeTruthy();
  fireEvent.click(screen.getByRole("treeitem", { name: "Settings" }));
  expect(await screen.findByRole("region", { name: "Settings" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Settings" })).toBeNull());
  cleanup();
});

test("page cards show the whole capture", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
    design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  const preview = await screen.findByRole("img", { name: "Preview of Home" });
  expect(preview.className).toContain("object-contain");
  expect(preview.className).not.toContain("object-cover");
  cleanup();
});

test("two selected cards can be compared side by side", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["card"] },
      card: { id: "card", type: "component", name: "StatCard", parentId: "page:/", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [
      { nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
      { nodeId: "card", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" },
    ],
    design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const home = document.querySelector('.react-flow__node[data-id="page:/"]');
  const card = document.querySelector('.react-flow__node[data-id="card"]');
  expect(home && card).toBeTruthy();
  fireEvent.click(home!);
  fireEvent.click(card!, { shiftKey: true });
  fireEvent.click(await screen.findByRole("button", { name: "Compare" }));
  const region = await screen.findByRole("region", { name: "Compare" });
  expect(region).toBeTruthy();
  expect(region.querySelector('img[alt="Preview of Home"]')).toBeTruthy();
  expect(region.querySelector('img[alt="Preview of StatCard"]')).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Compare" })).toBeNull());
  fireEvent.click(screen.getByRole("treeitem", { name: "Home" }));
  expect(screen.queryByRole("button", { name: "Compare" })).toBeNull();
  cleanup();
});

test("selecting a shared component shows its other usages", async () => {
  cleanup();
  const headerDef = { id: "components/header.tsx#Header", exportName: "Header", source: { file: "components/header.tsx", line: 1 }, needsProps: false };
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/", "page:/settings"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["page://Header"] },
      "page://Header": { id: "page://Header", type: "component", name: "Header", parentId: "page:/", children: [], definition: headerDef },
      "page:/settings": { id: "page:/settings", type: "page", name: "Settings", parentId: "app", children: ["page:/settings/Header"] },
      "page:/settings/Header": { id: "page:/settings/Header", type: "component", name: "Header", parentId: "page:/settings", children: [], definition: headerDef },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [
      { nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
      { nodeId: "page://Header", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" },
      { nodeId: "page:/settings", status: "ready", image: "cccccccccccccccc.png", revision: "r" },
      { nodeId: "page:/settings/Header", status: "ready", image: "dddddddddddddddd.png", revision: "r" },
    ],
    design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const header = document.querySelector('.react-flow__node[data-id="page://Header"]');
  expect(header).toBeTruthy();
  fireEvent.click(header!);
  expect(await screen.findByText(/Used in 1 other place/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Settings › Header" }));
  expect(document.querySelector('.react-flow__node.selected')?.getAttribute("data-id")).toBe("page:/settings/Header");
  cleanup();
});

test("a long list of other usages can be expanded", async () => {
  cleanup();
  const layoutDef = { id: "components/page-layout.tsx#PageLayout", exportName: "PageLayout", source: { file: "components/page-layout.tsx", line: 1 }, needsProps: false };
  const pages = Array.from({ length: 8 }, (_, i) => `/page-${i + 1}`);
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: pages.map((route) => `page:${route}`) },
      ...Object.fromEntries(pages.flatMap((route) => [
        [`page:${route}`, { id: `page:${route}`, type: "page", name: route, parentId: "app", children: [`page:${route}/PageLayout`] }],
        [`page:${route}/PageLayout`, { id: `page:${route}/PageLayout`, type: "component", name: "PageLayout", parentId: `page:${route}`, children: [], definition: layoutDef }],
      ])),
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "shared-layout",
    architecture,
    previews: [
      ...pages.map((route, i) => ({ nodeId: `page:${route}`, status: "ready", image: `${"a".repeat(15)}${i}.png`, revision: "r" })),
      ...pages.map((route, i) => ({ nodeId: `page:${route}/PageLayout`, status: "ready", image: `${"b".repeat(15)}${i}.png`, revision: "r" })),
    ],
    design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
    chat: { available: true, running: false, messages: [] },
  })));
  const descriptors = {
    scrollHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight"),
    clientHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight"),
  };
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get() { return this.classList?.contains("min-w-0") ? 64 : 16; } });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get() { return this.classList?.contains("line-clamp-1") ? 16 : 64; } });
  try {
    const { App } = await import("../src/ui/app/App");
    render(<App />);
    await screen.findByRole("heading", { name: "shared-layout" });
    fireEvent.click(document.querySelector('.react-flow__node[data-id="page:/page-1/PageLayout"]')!);
    expect(await screen.findByText(/Used in 7 other places/)).toBeTruthy();
    const expand = await screen.findByRole("button", { name: "Show all 7 other places" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText(/Used in 7 other places/).closest(".line-clamp-1")).toBeTruthy();
    fireEvent.click(expand);
    expect(screen.getByRole("button", { name: "Hide other places" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/Used in 7 other places/).closest(".line-clamp-1")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "/page-8 › PageLayout" }));
    expect(document.querySelector(".react-flow__node.selected")?.getAttribute("data-id")).toBe("page:/page-8/PageLayout");
  } finally {
    if (descriptors.scrollHeight) Object.defineProperty(HTMLElement.prototype, "scrollHeight", descriptors.scrollHeight);
    else delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
    if (descriptors.clientHeight) Object.defineProperty(HTMLElement.prototype, "clientHeight", descriptors.clientHeight);
    else delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
    cleanup();
  }
});

test("a variation that changes the design system is labelled before choosing", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "page:/", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "candidate", outOfScope: ["app/globals.css"], designSystem: ["app/globals.css"], revision: "v", history };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
    design: { branch: "main", revision: "r", pending: 0, history, variations: [variation], editing: [] },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  expect(await screen.findByText("Design system")).toBeTruthy();
  expect(screen.getByTitle("Changes the design system: app/globals.css")).toBeTruthy();
  const card = document.querySelector('.react-flow__node[data-id="variation:v1"]');
  expect(card).toBeTruthy();
  fireEvent.click(card!);
  expect(await screen.findByText("Changes the design system: app/globals.css")).toBeTruthy();
  const choose = screen.getByRole("button", { name: "Choose A: Compact" });
  expect(choose.getAttribute("aria-label")).toBeNull();
  expect(choose.className).not.toMatch(/(?:^|\s)w-control(?:\s|$)/);
  expect(choose.textContent).toContain("Choose");
  cleanup();
});

test("out-of-scope files stay hidden while a request is running", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "page:/", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "candidate", outOfScope: ["app/globals.css"], designSystem: [], revision: "v", history };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
    design: { branch: "main", revision: "r", pending: 0, history, variations: [variation], editing: [] },
    chat: { available: true, running: true, progress: "Correcting A", messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  expect(screen.queryByText("+1 file")).toBeNull();
  expect(screen.queryByText("Also changed: app/globals.css")).toBeNull();
  cleanup();
});

test("the chat panel shows when an external agent is working", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
    design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] },
    chat: { available: true, running: true, external: true, progress: "An external agent is working.", messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  expect(await screen.findByText("An external agent is working.")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Design request" })).toHaveProperty("disabled", false);
  cleanup();
});

test("a further request can be queued while the agent is working", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  let chat: { available: boolean; running: boolean; messages: { id: string; role: "user"; text: string }[]; queued?: { id: string; message: string; scope?: string }[]; paused?: boolean } = {
    available: true,
    running: true,
    messages: [{ id: "1", role: "user", text: "Make the heading shorter" }],
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/chat") {
      calls.push(JSON.parse(String(init.body)));
      chat = { ...chat, queued: [{ id: "q1", message: "Make the heading quieter", scope: "Home" }] };
    }
    if (url === "/api/chat/unqueue") {
      calls.push(["unqueue", JSON.parse(String(init.body))]);
      chat = { ...chat, queued: [] };
    }
    return new Response(JSON.stringify({ name: "demo", architecture, previews: [], chat, design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] } }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  const input = await screen.findByRole("textbox", { name: "Design request" });
  expect(input).toHaveProperty("disabled", false);
  fireEvent.change(input, { target: { value: "Make the heading quieter" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByText("Queued")).toBeTruthy();
  expect(screen.getByText("Home: Make the heading quieter")).toBeTruthy();
  expect(calls).toEqual([{ message: "Make the heading quieter", scope: null, kind: undefined, count: undefined }]);
  fireEvent.click(screen.getByRole("button", { name: "Remove queued request: Make the heading quieter" }));
  await waitFor(() => expect(screen.queryByText("Home: Make the heading quieter")).toBeNull());
  cleanup();
});

test("a node shows decision history for past explorations", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["card"] },
      card: { id: "card", type: "component", name: "StatCard", parentId: "page:/", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "card", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
    design: {
      branch: "main",
      revision: "r",
      pending: 0,
      history: { canUndo: false, canRedo: false },
      variations: [],
      editing: [],
      decisions: [{
        id: "e1",
        explorationId: "e1",
        lineId: "line",
        nodeId: "card",
        brief: "Cleaner cards",
        baseline: "base",
        outcome: "Chose B: Wide",
        chosenId: "v2",
        variations: [
          { id: "v1", letter: "A", name: "Compact", brief: "Cleaner cards", status: "discarded", report: "Compact cards.", capture: "bbbbbbbbbbbbbbbb.png", commit: "c1" },
          { id: "v2", letter: "B", name: "Wide", brief: "Cleaner cards", status: "integrated", report: "Wide cards.", capture: "cccccccccccccccc.png", commit: "c2" },
        ],
      }],
    },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const card = await waitFor(() => {
    const node = document.querySelector('.react-flow__node[data-id="card"]');
    expect(node).toBeTruthy();
    return node!;
  });
  fireEvent.click(card);
  const past = await screen.findByRole("button", { name: /Past explorations/ });
  expect(past.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Cleaner cards")).toBeNull();
  fireEvent.click(past);
  expect(await screen.findByText("Cleaner cards")).toBeTruthy();
  expect(screen.getByText("Chose B: Wide")).toBeTruthy();
  expect(screen.getByText("Wide cards.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Preview of B: Wide" }));
  const region = await screen.findByRole("region", { name: "B: Wide" });
  expect(region.querySelector('img[alt="Preview of B: Wide"]')).toBeTruthy();
  expect(screen.queryByRole("radio", { name: "Live" })).toBeNull();
  cleanup();
});

test("another usage of a shared component shows the same past explorations", async () => {
  cleanup();
  const headerDef = { id: "components/header.tsx#Header", exportName: "Header", source: { file: "components/header.tsx", line: 1 }, needsProps: false };
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/", "page:/settings"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["page://Header"] },
      "page://Header": { id: "page://Header", type: "component", name: "Header", parentId: "page:/", children: [], definition: headerDef },
      "page:/settings": { id: "page:/settings", type: "page", name: "Settings", parentId: "app", children: ["page:/settings/Header"] },
      "page:/settings/Header": { id: "page:/settings/Header", type: "component", name: "Header", parentId: "page:/settings", children: [], definition: headerDef },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [
      { nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
      { nodeId: "page://Header", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" },
      { nodeId: "page:/settings", status: "ready", image: "cccccccccccccccc.png", revision: "r" },
      { nodeId: "page:/settings/Header", status: "ready", image: "dddddddddddddddd.png", revision: "r" },
    ],
    design: {
      branch: "main",
      revision: "r",
      pending: 0,
      history: { canUndo: false, canRedo: false },
      variations: [],
      editing: [],
      decisions: [{
        id: "e1",
        explorationId: "e1",
        lineId: "line",
        nodeId: "page://Header",
        brief: "Three Header treatments",
        baseline: "base",
        outcome: "Chose B: Underlined",
        chosenId: "v2",
        variations: [
          { id: "v1", letter: "A", name: "Card bar", brief: "Three Header treatments", status: "discarded", report: null, capture: "bbbbbbbbbbbbbbbb.png", commit: "c1" },
          { id: "v2", letter: "B", name: "Underlined", brief: "Three Header treatments", status: "integrated", report: null, capture: "cccccccccccccccc.png", commit: "c2" },
        ],
      }],
    },
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const settingsHeader = await waitFor(() => {
    const node = document.querySelector('.react-flow__node[data-id="page:/settings/Header"]');
    expect(node).toBeTruthy();
    return node!;
  });
  fireEvent.click(settingsHeader);
  fireEvent.click(await screen.findByRole("button", { name: /Past explorations/ }));
  expect(await screen.findByText("Three Header treatments")).toBeTruthy();
  expect(screen.getByText("Chose B: Underlined")).toBeTruthy();
  cleanup();
});

test("the cockpit can be operated with the keyboard and named for assistive technology", async () => {
  cleanup();
  localStorage.clear();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/", "page:/settings"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["page://Header"] },
      "page://Header": { id: "page://Header", type: "component", name: "Header", parentId: "page:/", children: [] },
      "page:/settings": { id: "page:/settings", type: "page", name: "Settings", parentId: "app", children: ["page:/settings/Header"] },
      "page:/settings/Header": { id: "page:/settings/Header", type: "component", name: "Header", parentId: "page:/settings", children: [] },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "page:/", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "candidate", outOfScope: ["app/globals.css"], designSystem: ["app/globals.css"], revision: "v", history };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [
      { nodeId: "page:/", status: "failed", reason: "Nope", revision: "r" },
      { nodeId: "page://Header", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
      { nodeId: "page:/settings", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" },
      { nodeId: "page:/settings/Header", status: "ready", image: "cccccccccccccccc.png", revision: "r" },
    ],
    design: { branch: "main", revision: "r", pending: 0, history, variations: [variation], editing: [] },
    chat: { available: true, running: false, messages: [{ id: "1", role: "agent", text: "Ready when you are." }] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  expect(screen.getByRole("navigation", { name: "Skip" })).toBeTruthy();
  expect(screen.getByRole("navigation", { name: "Navigator" })).toBeTruthy();
  expect(screen.getByRole("main", { name: "Canvas" })).toBeTruthy();
  expect(screen.getByRole("complementary", { name: "Chat" })).toBeTruthy();
  expect(screen.getByRole("treeitem", { name: "Home, Unavailable, 1 variation" })).toBeTruthy();
  const homeRow = screen.getByRole("treeitem", { name: "Home, Unavailable, 1 variation" });
  expect(homeRow.querySelector(".h-control")?.textContent).toContain("Unavailable");
  expect(homeRow.querySelector(".h-control")?.textContent).toContain("1");
  expect(homeRow.getAttribute("aria-label")).toBe("Home, Unavailable, 1 variation");
  expect(document.querySelector('.react-flow__node[data-id="page://Header"]')?.getAttribute("aria-label")).toBe("Home › Header");
  expect(document.querySelector('.react-flow__node[data-id="page:/settings/Header"]')?.getAttribute("aria-label")).toBe("Settings › Header");
  expect(document.querySelector('.react-flow__node[data-id="variation:v1"]')?.getAttribute("aria-label")).toContain("Design system");
  expect(screen.getByRole("log")).toBeTruthy();

  const home = document.querySelector<HTMLElement>('.react-flow__node[data-id="page:/"]')!;
  fireEvent.click(home);
  home.focus();
  fireEvent.keyDown(home, { key: "ArrowDown" });
  await waitFor(() => expect(document.querySelector('.react-flow__node[data-id="variation:v1"]')?.classList.contains("selected")).toBe(true));
  fireEvent.keyDown(document.body, { key: "ArrowDown" });
  await waitFor(() => expect(document.querySelector('.react-flow__node[data-id="page:/settings"]')?.classList.contains("selected")).toBe(true));
  fireEvent.keyDown(document.body, { key: "Enter", shiftKey: true });
  expect(await screen.findByRole("button", { name: "Compare" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "ArrowUp" });
  await waitFor(() => expect(document.querySelector('.react-flow__node[data-id="variation:v1"]')?.classList.contains("selected")).toBe(true));

  fireEvent.click(document.querySelector('.react-flow__node[data-id="page:/settings"]')!);
  fireEvent.keyDown(document.body, { key: " " });
  expect(await screen.findByRole("region", { name: "Settings" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Settings" })).toBeNull());
  await waitFor(() => expect(document.activeElement?.getAttribute("data-id")).toBe("page:/settings"));
  cleanup();
});

test("keyboard shortcuts are listed from the top bar and the ? key", async () => {
  cleanup();
  localStorage.clear();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "failed", reason: "Nope", revision: "r" }],
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const help = screen.getByRole("button", { name: "Keyboard shortcuts" });
  expect(help).toBeTruthy();

  fireEvent.click(help);
  const sheet = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
  expect(sheet.textContent).toContain("Move between nodes and variations");
  expect(sheet.textContent).toContain("Show keyboard shortcuts");
  expect(sheet.textContent).toContain("Search for a node");
  expect(sheet.querySelector("kbd")?.textContent).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull());

  const home = document.querySelector<HTMLElement>('.react-flow__node[data-id="page:/"]')!;
  fireEvent.click(home);
  home.focus();
  fireEvent.keyDown(home, { key: "?" });
  expect(await screen.findByRole("dialog", { name: "Keyboard shortcuts" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: " " });
  expect(screen.queryByRole("region", { name: "Home" })).toBeNull();
  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(home));

  fireEvent.keyDown(home, { key: "?" });
  expect(await screen.findByRole("dialog", { name: "Keyboard shortcuts" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "?" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull());

  fireEvent.keyDown(document.body, { key: "Enter" });
  const chat = screen.getByRole("textbox", { name: "Design request" });
  expect(document.activeElement).toBe(chat);
  fireEvent.keyDown(chat, { key: "?" });
  expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();
  cleanup();
});

test("node search jumps to a matching outline node", async () => {
  cleanup();
  localStorage.clear();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/", "page:/settings"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["page://Header"] },
      "page://Header": { id: "page://Header", type: "component", name: "Header", parentId: "page:/", children: [] },
      "page:/settings": { id: "page:/settings", type: "page", name: "Settings", parentId: "app", children: ["page:/settings/Header"] },
      "page:/settings/Header": { id: "page:/settings/Header", type: "component", name: "Header", parentId: "page:/settings", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [
      { nodeId: "page:/", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" },
      { nodeId: "page://Header", status: "ready", image: "bbbbbbbbbbbbbbbb.png", revision: "r" },
      { nodeId: "page:/settings", status: "ready", image: "cccccccccccccccc.png", revision: "r" },
      { nodeId: "page:/settings/Header", status: "ready", image: "dddddddddddddddd.png", revision: "r" },
    ],
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  const agent = createAgent();
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const search = screen.getByRole("combobox", { name: "Search nodes" });
  expect(search).toBeTruthy();

  fireEvent.keyDown(document.body, { key: "k", metaKey: true });
  expect(document.activeElement).toBe(search);

  const result = await agent.act({ steps: [{ ref: "Search nodes", action: "setValue", args: ["Settings › Header"] }] });
  expect(result.ok, result.error?.message).toBe(true);
  await waitFor(() => expect(document.querySelector('.react-flow__node.selected')?.getAttribute("data-id")).toBe("page:/settings/Header"));
  expect(document.querySelector('.react-flow__node[data-id="page:/settings/Header"]')?.getAttribute("aria-label")).toBe("Settings › Header");
  cleanup();
});

test("a node shows revision history that can be previewed and restored", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["card"] },
      card: { id: "card", type: "component", name: "Card", parentId: "page:/", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
    },
  };
  const history = { canUndo: true, canRedo: false };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const action = url.startsWith("/api/design/") ? url.slice(12) : null;
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (action) calls.push([action, body]);
    const result = action === "history" ? (body.id === "card" ? {
      target: "design",
      revisions: [
        { id: 2, summary: "Compact card", current: true, abandoned: false },
        { id: 1, summary: "First card", current: false, abandoned: false },
      ],
      discarded: [{ id: "v9", letter: "A", name: "Quiet" }],
      archived: [{ id: "v8", letter: "B", name: "Wide", revisionId: 4 }],
    } : {
      target: "design",
      revisions: [
        { id: 2, summary: "Compact card", current: true, abandoned: false },
        { id: 1, summary: "Started", current: false, abandoned: false },
      ],
      discarded: [],
      archived: [],
    }) : action === "preview-revision" ? { title: "First card", image: "bbbbbbbbbbbbbbbb.png" }
      : action === "preview-variation" ? { title: "B: Wide", image: "cccccccccccccc.png" }
      : action === "restore-revision" ? { summary: "First card" }
      : action === "restore" ? {}
      : action === "discard" ? {}
      : undefined;
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [{ nodeId: "card", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
      design: { branch: "main", revision: "r", pending: 1, history, variations: [], editing: [] },
      chat: { available: true, running: false, messages: [] },
      result,
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["history", { id: null }]])));
  const card = document.querySelector('.react-flow__node[data-id="card"]');
  expect(card).toBeTruthy();
  fireEvent.click(card!);
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["history", { id: "card" }]])));
  const historyToggle = await screen.findByRole("button", { name: /History/ });
  expect(historyToggle.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Compact card")).toBeNull();
  fireEvent.click(historyToggle);
  expect(screen.queryByText("Started")).toBeNull();
  expect(await screen.findByText("Compact card")).toBeTruthy();
  expect(screen.getByText("Current")).toBeTruthy();
  expect(screen.getByText("A: Quiet")).toBeTruthy();
  expect(screen.getByText("Archived variations")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Preview First card" }));
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["preview-revision", { id: "card", revision: 1 }]])));
  expect(await screen.findByRole("region", { name: "First card" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  fireEvent.click(screen.getAllByRole("button", { name: "Restore" })[0]!);
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["restore-revision", { id: "card", revision: 1 }]])));
  fireEvent.click(screen.getByRole("button", { name: "Preview B: Wide" }));
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["preview-variation", { id: "v8" }]])));
  expect(await screen.findByRole("region", { name: "B: Wide" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Restore B: Wide" }));
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["restore", { id: "v8" }]])));
  fireEvent.click(screen.getByRole("button", { name: "Discard B: Wide" }));
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["discard", { id: "v8" }]])));
  cleanup();
});

test("a ready variation can be archived from its card", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["card"] },
      card: { id: "card", type: "component", name: "Card", parentId: "page:/", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "card", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "candidate", outOfScope: [], designSystem: [], revision: "v", history };
  let design = { branch: "main", revision: "r", pending: 0, history, variations: [variation], editing: [] };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const action = url.startsWith("/api/design/") ? url.slice(12) : null;
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (action && action !== "history") calls.push([action, body]);
    if (action === "archive") design = { ...design, variations: [] };
    const result = action === "history" ? { target: "design", revisions: [], discarded: [], archived: design.variations.length ? [] : [{ id: "v1", letter: "A", name: "Compact", revisionId: 1 }] } : {};
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [{ nodeId: "card", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
      design,
      chat: { available: true, running: false, messages: [] },
      result,
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Archive A: Compact" }));
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["archive", { id: "v1" }]])));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Choose A: Compact" })).toBeNull());
  const card = document.querySelector('.react-flow__node[data-id="card"]');
  fireEvent.click(card!);
  fireEvent.click(await screen.findByRole("button", { name: /History/ }));
  expect(await screen.findByText("Archived variations")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Preview A: Compact" })).toBeTruthy();
  cleanup();
});

test("developer details stay closed until asked, then show source, branches and log", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: ["card"] },
      card: { id: "card", type: "component", name: "Card", parentId: "page:/", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
    },
  };
  const history = { canUndo: false, canRedo: false };
  const variation = { id: "v1", nodeId: "card", letter: "A", name: "Compact", brief: "Smaller", parentId: null, status: "candidate", outOfScope: [], designSystem: [], revision: "abcdef1", history };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const action = url.startsWith("/api/design/") ? url.slice(12) : null;
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (action) calls.push([action, body]);
    const result = action === "details" ? {
      source: { file: "card.tsx", line: 1 },
      canOpen: true,
      files: ["card.tsx"],
      diff: "-card\n+compact\n",
      branches: { source: "main", current: "main" },
      refs: [{ name: "refs/cockpit/line/design", commit: "abcdef1" }],
      log: [{ summary: "Compact card", commit: "abcdef1" }],
    } : action === "open-source" ? { file: "card.tsx", line: 1 } : undefined;
    return new Response(JSON.stringify({
      name: "demo",
      architecture,
      previews: [{ nodeId: "card", status: "ready", image: "aaaaaaaaaaaaaaaa.png", revision: "r" }],
      design: { branch: "main", revision: "r", pending: 0, history, variations: [variation], editing: [] },
      chat: { available: true, running: false, messages: [] },
      result,
    }));
  });
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  expect(screen.queryByRole("complementary", { name: "Developer details" })).toBeNull();
  const card = document.querySelector('.react-flow__node[data-id="card"]');
  expect(card).toBeTruthy();
  fireEvent.click(card!);
  fireEvent.click(screen.getByRole("button", { name: "Developer details" }));
  const panel = await screen.findByRole("complementary", { name: "Developer details" });
  expect(panel.textContent).toContain("card.tsx:1");
  expect(panel.textContent).toContain("Source main");
  expect(panel.textContent).toContain("Compact card");
  fireEvent.click(screen.getByRole("button", { name: "Open in editor" }));
  await waitFor(() => expect(calls).toEqual(expect.arrayContaining([["details", { id: "card" }], ["open-source", { id: "card" }]])));
  fireEvent.click(screen.getByRole("button", { name: "Close developer details" }));
  await waitFor(() => expect(screen.queryByRole("complementary", { name: "Developer details" })).toBeNull());
  cleanup();
});

test("constraints are included in the design request", async () => {
  cleanup();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/chat") calls.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ name: "demo", architecture, previews: [], chat: { available: true, running: false, messages: [] }, design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] } }));
  });
  const { App } = await import("../src/ui/app/App");
  const agent = createAgent();
  render(<App />);
  await screen.findByRole("textbox", { name: "Design request" });
  const selected = await agent.act({ steps: [{ ref: "Navigator", action: "setValue", args: ["Home"] }] });
  expect(selected.ok, selected.error?.message).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Constraints" }));
  expect(await screen.findByRole("dialog", { name: "Constraints" })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Keep current" }));
  fireEvent.click(screen.getByRole("radio", { name: "Compact" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Colour" }));
  fireEvent.click(screen.getByRole("radio", { name: "4" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(await screen.findByText("4 options · Keep layout · Compact · May change spacing, typography, content")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Show 4 options" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show 4 options" }));
  await waitFor(() => expect(calls).toEqual([{
    message: "Show me four options for this.",
    scope: "page:/",
    kind: "explore",
    count: 4,
    constraints: { layout: "keep", density: "compact", mayChange: ["spacing", "typography", "content"] },
  }]));
  fireEvent.change(screen.getByRole("textbox", { name: "Design request" }), { target: { value: "Make the cards denser" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(calls[1]).toEqual({
    message: "Make the cards denser",
    scope: "page:/",
    constraints: { layout: "keep", density: "compact", mayChange: ["spacing", "typography", "content"] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Constraints" }));
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.queryByText(/Keep layout/)).toBeNull();
  expect(screen.getByRole("button", { name: "Show 3 options" })).toBeTruthy();
  cleanup();
});

test("chat sends the chosen secondary state with an exploration", async () => {
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  const calls: unknown[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/chat") calls.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ name: "demo", architecture, previews: [], chat: { available: true, running: false, messages: [] }, design: { branch: "main", revision: "r", pending: 0, history: { canUndo: false, canRedo: false }, variations: [], editing: [] } }));
  });
  const { App } = await import("../src/ui/app/App");
  const agent = createAgent();
  render(<App />);
  await screen.findByRole("textbox", { name: "Design request" });
  const selected = await agent.act({ steps: [{ ref: "Navigator", action: "setValue", args: ["Home"] }] });
  expect(selected.ok, selected.error?.message).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Default state" }));
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Hover" }));
  expect(screen.getByRole("button", { name: "Hover" }).textContent).toContain("Hover");
  expect(screen.getByText("Hover", { selector: "p" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show 3 options" }));
  await waitFor(() => expect(calls).toEqual([{
    message: "Show me three hover options for this.",
    scope: "page:/",
    kind: "explore",
    count: 3,
    state: "hover",
  }]));
  fireEvent.change(screen.getByRole("textbox", { name: "Design request" }), { target: { value: "Try a stronger hover" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(calls[1]).toEqual({
    message: "Try a stronger hover",
    scope: "page:/",
    state: "hover",
  });
  fireEvent.click(screen.getByRole("button", { name: "Hover" }));
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Default state" }));
  expect(screen.getByRole("button", { name: "Default state" }).textContent).toContain("Default state");
  expect(screen.queryByText("Hover", { selector: "p" })).toBeNull();
  cleanup();
});

test("navigator and chat sidebars can collapse and expand", async () => {
  cleanup();
  localStorage.clear();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "failed", reason: "Nope", revision: "r" }],
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  fireEvent.click(screen.getByRole("button", { name: "Collapse navigator" }));
  expect(await screen.findByRole("button", { name: "Expand navigator" })).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "Navigator" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Expand navigator" }));
  expect(await screen.findByRole("navigation", { name: "Navigator" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Collapse chat" }));
  expect(await screen.findByRole("button", { name: "Expand chat" })).toBeTruthy();
  expect(screen.queryByRole("complementary", { name: "Chat" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Expand chat" }));
  expect(await screen.findByRole("complementary", { name: "Chat" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Collapse navigator" }));
  fireEvent.click(screen.getByRole("button", { name: "Collapse chat" }));
  cleanup();
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  expect(await screen.findByRole("button", { name: "Expand navigator" })).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "Navigator" })).toBeNull();
  expect(await screen.findByRole("button", { name: "Expand chat" })).toBeTruthy();
  expect(screen.queryByRole("complementary", { name: "Chat" })).toBeNull();
  cleanup();
});

test("canvas zoom can go in past the previous 2× limit", async () => {
  cleanup();
  localStorage.clear();
  const architecture = {
    rootId: "app",
    warnings: [],
    nodes: {
      app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
      "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", children: [] },
    },
  };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({
    name: "demo",
    architecture,
    previews: [{ nodeId: "page:/", status: "failed", reason: "Nope", revision: "r" }],
    chat: { available: true, running: false, messages: [] },
  })));
  const { App } = await import("../src/ui/app/App");
  render(<App />);
  await screen.findByRole("heading", { name: "demo" });
  const zoom = () => {
    const transform = document.querySelector(".react-flow__viewport")?.getAttribute("style") ?? "";
    const match = /scale\(([\d.]+)\)/.exec(transform);
    return match ? Number(match[1]) : 0;
  };
  for (let i = 0; i < 20; i++) fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  await waitFor(() => expect(zoom()).toBeGreaterThan(2));
  const peak = zoom();
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  expect(zoom()).toBe(peak);
  expect(peak).toBeLessThanOrEqual(6);
  cleanup();
});
