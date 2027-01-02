import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright";
import type { DevServer, FrameworkAdapter, PreviewTarget } from "../../frameworks/types";
import type { ArchitectureModel, ArchitectureNode } from "../architecture/types";
import type { PreviewRefresh } from "./affect";
import { contextNode, parsePreviewKey, previewKey, type PreviewContext } from "./context";
import { ensureGeneratedHarnesses, harnessFor } from "./harness";
import type { Fidelity, LivePreview, PreviewState } from "./types";
import { DEFAULT_VIEWPORT, viewportKey, type ViewportSize } from "./viewport";
import { applyPreviewState } from "./apply-state";
import { startLiveProxy } from "./live-proxy";
import { installSiteScope } from "../site-scope/install";
import { isClipCaptureError, measureComponentPreview } from "./measure";
import { settlePreview } from "./settle";
import { parseNodeState, type NodeState } from "../variations/states";

export { settlePreview } from "./settle";
export { measureComponentPreview } from "./measure";

const hash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 16);

export interface PreviewOptions {
  adapter: FrameworkAdapter;
  workspace: string;
  cacheDir: string;
  routeParams?: Record<string, Record<string, string>>;
  harnessSource?: string;
  onChange: (state: PreviewState) => void;
}

export { harnessFor } from "./harness";

async function launchBrowser() {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!(error as Error).message.includes("Executable doesn't exist")) throw error;
    return chromium.launch({ channel: "chrome" }).catch(() => {
      throw error;
    });
  }
}

export class PreviewService {
  private states = new Map<string, PreviewState>();
  private queue: string[] = [];
  private running = false;
  private server?: DevServer;
  private liveProxy?: DevServer;
  private browser?: Browser;
  private model!: ArchitectureModel;
  private revision = "";
  private mountedRevision = "";
  private generation = 0;
  private closed = false;
  private setupError?: Error;
  private stale = new Set<string>();
  private siteStamp = "";

  constructor(private options: PreviewOptions) {
    fs.mkdirSync(options.cacheDir, { recursive: true });
  }

  setModel(model: ArchitectureModel) {
    this.model = model;
  }

  load(model: ArchitectureModel, revision: string, routeParams = this.options.routeParams, refresh?: PreviewRefresh, defer?: (nodeId: string) => boolean) {
    this.options.routeParams = routeParams;
    this.model = model;
    if (revision !== this.revision) {
      this.generation++;
      const previous = [...this.states.values()];
      this.states.clear();
      this.queue = [];
      this.stale.clear();
      this.revision = revision;
      for (const old of previous) {
        const context = old.context ?? "isolated";
        const viewport = old.viewport ?? DEFAULT_VIEWPORT;
        const node = model.nodes[old.nodeId];
        if (!node) continue;
        const key = previewKey(old.nodeId, context, viewport);
        if (this.unaffected(old, context, refresh) && this.keep(old, revision)) continue;
        const cached = this.cached(old.nodeId, context, revision, viewport);
        if (cached) this.states.set(key, cached);
        else if (old.image && defer?.(old.nodeId)) {
          this.states.set(key, { nodeId: old.nodeId, context, viewport, status: old.status === "failed" ? "failed" : "ready", image: old.image, fidelity: old.fidelity, reason: old.reason, revision, stale: true });
          this.stale.add(key);
        } else if (old.image) {
          this.states.set(key, { nodeId: old.nodeId, context, viewport, status: "pending", image: old.image, fidelity: old.fidelity, revision });
          this.queue.push(key);
        }
      }
    }
    this.revision = revision;
    this.setupError = undefined;
    this.ensureMounted();
    void this.drain();
  }

  retargetRevision(revision: string) {
    if (!revision || revision === this.revision) return;
    const previous = [...this.states.values()];
    this.states.clear();
    for (const old of previous) {
      if (this.keep(old, revision)) continue;
      const context = old.context ?? "isolated";
      const viewport = old.viewport ?? DEFAULT_VIEWPORT;
      this.states.set(previewKey(old.nodeId, context, viewport), { ...old, context, viewport, revision });
    }
    this.revision = revision;
  }

  cachedAt(node: ArchitectureNode, revision: string, viewport: ViewportSize = DEFAULT_VIEWPORT, state: NodeState = "default") {
    return this.cachedSubject(node, revision, viewport, state);
  }

  forget(node: ArchitectureNode, revision: string, viewport: ViewportSize = DEFAULT_VIEWPORT, state: NodeState = "default") {
    fs.rmSync(this.metaFile(node, revision, viewport, state), { force: true });
  }

  async renderAt(node: ArchitectureNode, revision: string, checkout: () => void, viewport: ViewportSize = DEFAULT_VIEWPORT, state: NodeState = "default") {
    const hit = this.cachedSubject(node, revision, viewport, state);
    if (hit) return hit;
    this.setupError = undefined;
    if (revision !== this.revision) {
      checkout();
      this.revision = revision;
    }
    const shared = this.options.harnessSource && harnessFor(this.options.harnessSource, node);
    if (shared && !harnessFor(this.options.workspace, node)) {
      fs.mkdirSync(path.dirname(path.join(this.options.workspace, shared)), { recursive: true });
      fs.copyFileSync(path.join(this.options.harnessSource!, shared), path.join(this.options.workspace, shared));
    }
    const targets: PreviewTarget[] = node.type === "component" && node.definition
      ? [{ key: hash(node.definition.id), definition: node.definition, harness: harnessFor(this.options.workspace, node) }]
      : [];
    this.options.adapter.mountPreviews(this.options.workspace, targets, revision);
    this.mountedRevision = this.revision;
    const captured = await this.capture(node, revision, viewport, state);
    if (captured.status === "ready") fs.writeFileSync(this.metaFile(node, revision, viewport, state), JSON.stringify(captured));
    return captured;
  }

  setRouteParams(params: Record<string, Record<string, string>>) {
    this.options.routeParams = params;
  }

  all() {
    return [...this.states.values()];
  }

  request(ids: string[], context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) {
    for (const id of ids) {
      const key = previewKey(id, context, viewport);
      if (this.stale.has(key)) {
        const old = this.states.get(key);
        this.stale.delete(key);
        this.set({ nodeId: id, context, viewport, status: "pending", image: old?.image, fidelity: old?.fidelity, revision: this.revision });
        this.queue.push(key);
        continue;
      }
      if (this.states.has(key)) continue;
      const cached = this.cached(id, context, this.revision, viewport);
      if (cached) {
        this.set(cached);
        continue;
      }
      if (!this.resolve(id, context) && context !== "isolated") {
        this.set(this.missing(id, context, viewport));
        continue;
      }
      if (context === "isolated" && (!this.model.nodes[id] || this.model.nodes[id]!.type === "application")) continue;
      this.set({ nodeId: id, context, viewport, status: "pending", revision: this.revision });
      this.queue.push(key);
    }
    if (ids.length) this.setupError = undefined;
    void this.drain();
  }

  flush(view: "app" | "site" | "design-system") {
    if (view === "site") return;
    for (const key of [...this.stale]) {
      const { nodeId, context, viewport } = parsePreviewKey(key);
      const library = nodeId.startsWith("ds:");
      if (view === "app" && library) continue;
      if (view === "design-system" && !library) continue;
      this.request([nodeId], context, viewport);
    }
  }

  retry(id: string, context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) {
    const key = previewKey(id, context, viewport);
    this.stale.delete(key);
    if (this.states.get(key)?.status === "pending") return;
    const subject = this.resolve(id, context);
    if (subject) fs.rmSync(this.metaFile(subject, this.revision, viewport), { force: true });
    this.states.delete(key);
    this.request([id], context, viewport);
  }

  imagePath(name: string) {
    return /^[a-f0-9]+\.png$/.test(name) ? path.join(this.options.cacheDir, name) : null;
  }

  private resolve(id: string, context: PreviewContext, revision = this.revision) {
    if (!this.model) return null;
    void revision;
    return contextNode(this.model, id, context);
  }

  private missing(id: string, context: PreviewContext, viewport: ViewportSize): PreviewState {
    const reason = context === "parent" ? "This node has no parent context." : "This node has no page context.";
    return { nodeId: id, context, viewport, status: "failed", fidelity: "unavailable", reason, revision: this.revision };
  }

  private key(node: ArchitectureNode, revision = this.revision, viewport: ViewportSize = DEFAULT_VIEWPORT, state: NodeState = "default") {
    const subject = node.type === "component" ? (node.definition?.id ?? node.id) : node.id;
    const focus = parseNodeState(state);
    return hash(`${revision}|${subject}|isolated|${viewportKey(viewport)}${focus === "default" ? "" : `|${focus}`}|capture-5`);
  }

  private metaFile(node: ArchitectureNode, revision = this.revision, viewport: ViewportSize = DEFAULT_VIEWPORT, state: NodeState = "default") {
    return path.join(this.options.cacheDir, `${this.key(node, revision, viewport, state)}.json`);
  }

  private cachedSubject(node: ArchitectureNode, revision = this.revision, viewport: ViewportSize = DEFAULT_VIEWPORT, state: NodeState = "default"): PreviewState | null {
    const file = this.metaFile(node, revision, viewport, state);
    if (!fs.existsSync(file)) return null;
    const captured = JSON.parse(fs.readFileSync(file, "utf8")) as PreviewState;
    return { ...captured, nodeId: node.id, context: "isolated", viewport: captured.viewport ?? viewport };
  }

  private cached(id: string, context: PreviewContext, revision = this.revision, viewport: ViewportSize = DEFAULT_VIEWPORT): PreviewState | null {
    const subject = this.resolve(id, context, revision);
    if (!subject) return null;
    const hit = this.cachedSubject(subject, revision, viewport);
    return hit ? { ...hit, nodeId: id, context, viewport } : null;
  }

  private unaffected(old: PreviewState, context: PreviewContext, refresh?: PreviewRefresh) {
    if (!refresh || refresh === "all") return false;
    const subject = this.resolve(old.nodeId, context);
    return !!subject && !refresh.has(subject.id);
  }

  private keep(old: PreviewState, revision: string) {
    const context = old.context ?? "isolated";
    const viewport = old.viewport ?? DEFAULT_VIEWPORT;
    const key = previewKey(old.nodeId, context, viewport);
    if (old.image && !fs.existsSync(path.join(this.options.cacheDir, old.image))) return false;
    if (old.status === "failed") {
      this.states.set(key, { ...old, context, viewport, revision });
      return true;
    }
    if (old.status !== "ready" || !old.image) return false;
    const subject = this.resolve(old.nodeId, context);
    if (subject) this.retarget(subject, old, revision, viewport);
    const cached = this.cached(old.nodeId, context, revision, viewport);
    this.states.set(key, cached ?? { nodeId: old.nodeId, context, viewport, status: "ready", image: old.image, fidelity: old.fidelity, revision });
    return true;
  }

  private retarget(subject: ArchitectureNode, old: PreviewState, revision: string, viewport: ViewportSize) {
    const to = this.metaFile(subject, revision, viewport);
    if (fs.existsSync(to) || !old.image) return;
    const from = old.revision ? this.cachedSubject(subject, old.revision, viewport) : null;
    const captured = from ?? { nodeId: subject.id, context: "isolated" as const, viewport, status: "ready" as const, fidelity: old.fidelity, image: old.image, revision };
    if (captured.status === "ready" && captured.image) fs.writeFileSync(to, JSON.stringify({ ...captured, nodeId: subject.id, context: "isolated", viewport, revision }));
  }

  private set(state: PreviewState) {
    const context = state.context ?? "isolated";
    const viewport = state.viewport ?? DEFAULT_VIEWPORT;
    this.states.set(previewKey(state.nodeId, context, viewport), { ...state, context, viewport });
    this.options.onChange({ ...state, context, viewport });
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    try {
      this.ensureMounted();
      while (this.queue.length && !this.closed) {
        const key = this.queue.shift()!;
        const { nodeId, context, viewport } = parsePreviewKey(key);
        const subject = this.resolve(nodeId, context);
        if (!subject) {
          this.set(this.missing(nodeId, context, viewport));
          continue;
        }
        const revision = this.revision;
        const generation = this.generation;
        const meta = this.metaFile(subject, revision, viewport);
        let state = this.cached(nodeId, context, revision, viewport);
        if (!state) {
          const captured = await this.capture(subject, revision, viewport);
          if (this.closed) return;
          if (generation !== this.generation) continue;
          if (captured.status === "ready") fs.writeFileSync(meta, JSON.stringify({ ...captured, nodeId: subject.id, context: "isolated", viewport }));
          state = { ...captured, nodeId, context, viewport };
        }
        this.set(state);
      }
    } finally {
      this.running = false;
    }
  }

  private ensureMounted() {
    if (!this.model) return;
    const stamp = installSiteScope(this.options.workspace, this.model);
    this.options.adapter.prepareDev?.(this.options.workspace);
    if (this.server && this.siteStamp && stamp !== this.siteStamp) {
      this.liveProxy?.stop();
      this.liveProxy = undefined;
      this.server.stop();
      this.server = undefined;
    }
    this.siteStamp = stamp;
    if (this.mountedRevision === this.revision) return;
    if (!this.options.harnessSource) ensureGeneratedHarnesses(this.options.workspace, this.model);
    const targets = new Map<string, PreviewTarget>();
    for (const node of Object.values(this.model.nodes)) {
      if (node.type !== "component" || !node.definition) continue;
      const key = hash(node.definition.id);
      targets.set(key, { key, definition: node.definition, harness: harnessFor(this.options.workspace, node) });
    }
    this.options.adapter.mountPreviews(this.options.workspace, [...targets.values()], this.revision);
    this.mountedRevision = this.revision;
  }

  private async ensureServer() {
    if (this.setupError) throw this.setupError;
    this.ensureMounted();
    const { adapter, workspace } = this.options;
    this.server ??= await adapter.startDev(workspace);
    if (this.closed) this.server.stop();
    for (let i = 0; i < 50; i++) {
      const res = await fetch(this.server.url + adapter.previewPath("revision"));
      if ((await res.text()) === this.revision) return this.server;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error("The preview server did not load the current design.");
  }

  private async ensure() {
    const server = await this.ensureServer();
    this.browser ??= await launchBrowser();
    if (this.closed) await this.browser.close();
    void server;
    return this.browser;
  }

  async live(id: string, context: PreviewContext = "isolated"): Promise<LivePreview> {
    const subject = this.resolve(id, context);
    if (!subject) {
      return { revision: this.revision, reason: context === "parent" ? "This node has no parent context." : "This node has no page context." };
    }
    return this.liveTarget(subject, this.revision);
  }

  async liveSite(): Promise<LivePreview> {
    const fail = (reason: string): LivePreview => ({ revision: this.revision, reason });
    try {
      this.setupError = undefined;
      this.ensureMounted();
      const server = await this.ensureServer().catch((error) => {
        this.setupError = error as Error;
        throw error;
      });
      const liveUrl = async () => {
        this.liveProxy ??= await startLiveProxy(server.url);
        return this.liveProxy.url + "/";
      };
      for (let i = 0; i < 20; i++) {
        const res = await fetch(server.url + "/");
        if (res.status >= 400) return fail(`The page returned status ${res.status}.`);
        const marker = await fetch(server.url + this.options.adapter.previewPath("revision"));
        if ((await marker.text()) === this.revision) return { url: await liveUrl(), revision: this.revision };
        await new Promise((r) => setTimeout(r, 150));
      }
      return fail("The site did not load the current design.");
    } catch (error) {
      return fail((error as Error).message.split("\n")[0]!);
    }
  }

  async liveTarget(node: ArchitectureNode, revision: string, checkout?: () => void): Promise<LivePreview> {
    const fail = (reason: string): LivePreview => ({ revision, reason });
    try {
      this.setupError = undefined;
      if (revision !== this.revision) {
        checkout?.();
        this.revision = revision;
      }
      this.ensureMounted();
      if (this.options.harnessSource) {
        const shared = harnessFor(this.options.harnessSource, node);
        if (shared && !harnessFor(this.options.workspace, node)) {
          fs.mkdirSync(path.dirname(path.join(this.options.workspace, shared)), { recursive: true });
          fs.copyFileSync(path.join(this.options.harnessSource, shared), path.join(this.options.workspace, shared));
        }
        const targets: PreviewTarget[] = node.type === "component" && node.definition
          ? [{ key: hash(node.definition.id), definition: node.definition, harness: harnessFor(this.options.workspace, node) }]
          : [];
        this.options.adapter.mountPreviews(this.options.workspace, targets, revision);
      }
      if (node.type === "component" && !node.definition) return fail(node.uncertain ?? "This node's component could not be confirmed.");
      const target = node.type === "component" ? this.options.adapter.previewPath(hash(node.definition!.id)) : this.routeFor(node);
      if (!target) return fail("This route needs sample parameters.");
      const server = await this.ensureServer().catch((error) => {
        this.setupError = error as Error;
        throw error;
      });
      const pageUrl = server.url + target;
      const liveUrl = async () => {
        this.liveProxy ??= await startLiveProxy(server.url);
        return this.liveProxy.url + target;
      };
      for (let i = 0; i < 20; i++) {
        const res = await fetch(pageUrl);
        const body = await res.text();
        if (node.type === "component") {
          if (res.status >= 400 || !body.includes("data-cockpit-preview")) return fail("This component needs a preview harness.");
          if (body.includes(`data-cockpit-revision="${revision}"`) || body.includes(`data-cockpit-revision=${revision}`)) return { url: await liveUrl(), revision };
        } else if (res.status < 400) {
          const marker = await fetch(server.url + this.options.adapter.previewPath("revision"));
          if ((await marker.text()) === revision) return { url: await liveUrl(), revision };
        } else return fail(`The page returned status ${res.status}.`);
        await new Promise((r) => setTimeout(r, 150));
      }
      return fail("The preview did not load the current design.");
    } catch (error) {
      return fail((error as Error).message.split("\n")[0]!);
    }
  }

  private routeFor(node: ArchitectureNode) {
    const route = node.route!;
    if (!route.includes("[")) return route;
    const params = this.options.routeParams?.[route];
    if (!params) return null;
    const filled = route.replace(/\[\[?(?:\.\.\.)?([^\]]+)\]?\]/g, (m, name) => params[name] ?? m);
    return filled.includes("[") ? null : filled;
  }

  private async capture(node: ArchitectureNode, revision: string, viewport: ViewportSize, state: NodeState = "default"): Promise<PreviewState> {
    const first = await this.captureOnce(node, revision, viewport, state);
    if (first.status !== "failed" || this.setupError || this.closed || node.definition?.needsProps || (node.type !== "component" && !this.routeFor(node))) return first;
    await new Promise((r) => setTimeout(r, 500));
    return this.captureOnce(node, revision, viewport, state);
  }

  private async captureOnce(node: ArchitectureNode, revision: string, viewport: ViewportSize, state: NodeState = "default"): Promise<PreviewState> {
    const fail = (reason: string): PreviewState => ({ nodeId: node.id, context: "isolated", viewport, status: "failed", fidelity: "unavailable", reason, revision });
    const image = `${this.key(node, revision, viewport, state)}.png`;
    try {
      const isComponent = node.type === "component";
      if (isComponent && !node.definition) return fail(node.uncertain ?? "This node's component could not be confirmed.");
      const target = isComponent ? this.options.adapter.previewPath(hash(node.definition!.id)) : this.routeFor(node);
      if (!target) return fail("This route needs sample parameters.");
      const browser = await this.ensure().catch((error) => {
        this.setupError = error as Error;
        throw error;
      });
      const page = await browser.newPage({ viewport });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        const res = await page.goto(this.server!.url + target, { waitUntil: "load", timeout: 60_000 });
        if (!res || res.status() >= 400) return fail(isComponent ? "This component needs a preview harness." : `The page returned status ${res?.status()}.`);
        await settlePreview(page, this.options.adapter.captureStyles);
        const file = path.join(this.options.cacheDir, image);
        let fidelity: Fidelity = "route";
        if (isComponent) {
          const el = page.locator("[data-cockpit-preview]");
          if ((await el.count()) === 0) return fail("This component needs a preview harness.");
          for (let i = 0; (await el.getAttribute("data-cockpit-revision")) !== revision; i++) {
            if (i > 20) return fail("The preview did not load the current design.");
            await page.waitForTimeout(150);
            await page.reload({ waitUntil: "load" });
            await settlePreview(page, this.options.adapter.captureStyles);
          }
          await el.evaluate((root: HTMLElement) => {
            for (let n: HTMLElement | null = root; n && n !== document.body; n = n.parentElement) {
              const parent: HTMLElement | null = n.parentElement;
              if (!parent) break;
              for (const sib of Array.from(parent.children) as HTMLElement[]) if (sib !== n) sib.style.setProperty("display", "none", "important");
              parent.style.setProperty("display", "block", "important");
              parent.style.setProperty("padding", "0", "important");
              parent.style.setProperty("margin", "0", "important");
              parent.style.setProperty("min-height", "0", "important");
            }
          });
          await applyPreviewState(page, state, isComponent);
          await el.evaluate((root: HTMLElement, size: { width: number; height: number }) => {
            root.style.width = `${size.width}px`;
            root.style.minHeight = `${size.height}px`;
          }, viewport);
          const measured = await measureComponentPreview(page);
          if (measured.kind === "empty") return fail("This component rendered nothing visible.");
          if (measured.kind === "hidden") return fail("This component is visually hidden.");
          try {
            await page.screenshot({ path: file, clip: { ...measured.box, height: Math.min(measured.box.height, 1600) }, fullPage: true });
          } catch (error) {
            const message = (error as Error).message;
            if (isClipCaptureError(message)) return fail("This component is visually hidden.");
            throw error;
          }
          fidelity = harnessFor(this.options.workspace, node) || !node.definition!.needsProps ? "harnessed" : "partial";
        } else {
          await applyPreviewState(page, state, isComponent);
          await page.screenshot({ path: file });
        }
        if (errors.length) {
          fs.rmSync(file, { force: true });
          return fail(isComponent && !harnessFor(this.options.workspace, node) ? "This component needs a preview harness." : errors[0]!);
        }
        const reason = fidelity === "partial" ? "Rendered without sample props." : undefined;
        return { nodeId: node.id, context: "isolated", viewport, status: "ready", fidelity, image, reason, revision };
      } finally {
        await page.close().catch(() => {});
      }
    } catch (error) {
      const message = (error as Error).message;
      if (message.includes("Executable doesn't exist")) return fail("The preview browser is missing. Run npx playwright install chromium.");
      return fail(message.split("\n")[0]!);
    }
  }

  async close() {
    this.closed = true;
    this.liveProxy?.stop();
    this.server?.stop();
    await this.browser?.close().catch(() => {});
  }
}
