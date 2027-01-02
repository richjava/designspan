import fs from "node:fs";
import path from "node:path";
import type { FrameworkAdapter } from "../frameworks/types";
import { git, Repo } from "../git/repo";
import { prepareRenderWorkspace, workspaceRoot } from "../git/workspace";
import { discoverArchitecture } from "./architecture/discover";
import { usagePath } from "./architecture/shared";
import type { ArchitectureModel } from "./architecture/types";
import { grokBuild } from "../agents/grok-build";
import type { AgentAdapter, ChatQuestion } from "../agents/contract/types";
import { readMetadata, writeMetadata } from "./config";
import { isPreviewContext, type PreviewContext } from "./previews/context";
import { DEFAULT_VIEWPORT, isDefaultViewport, parseViewport, sameViewport, type ViewportSize } from "./previews/viewport";
import { watchHost } from "./watch";
import { ensureGeneratedHarnesses } from "./previews/harness";
import { changeRegister } from "./previews/register";
import { PreviewService } from "./previews/service";
import type { LivePreview, PreviewState } from "./previews/types";
import { VariationPreviews } from "./previews/variations";
import { parseConstraints } from "./requests/constraints";
import { optionalNodeState } from "./variations/states";
import { RequestService } from "./requests/service";
import type { AgentTool } from "../agents/contract/types";
import { Store } from "./state/store";
import { developerDetails, openSourceFile, sourceFile } from "./details";
import { DESIGN, VariationService } from "./variations/service";
import { variationKey, type ApplyOptions } from "./variations/types";
import {
  DESIGN_SYSTEM_REFRESH_MESSAGE,
  DESIGN_SYSTEM_SETUP_MESSAGE,
  ensureDesignSystemConfig,
  iconFilePath,
  loadDesignSystemView,
  needsDesignSystemDiscovery,
  sourceStamp,
  withLibraryNodes,
  type DesignSystemView,
} from "./design-system-canvas";
import { isDesignSystemId } from "./design-system-types";

export class Cockpit {
  readonly name: string;
  readonly repo: Repo;
  readonly store: Store;
  readonly variations: VariationService;
  readonly previews: PreviewService;
  readonly variationPreviews: VariationPreviews;
  readonly requests: RequestService;
  model!: ArchitectureModel;
  designSystem!: DesignSystemView;
  emit: (event: string, data: unknown) => void = () => {};
  private worktree: string;
  private workspace: string;
  private shown = "";
  private architectureDirty = true;
  private renderer: PreviewService;
  private stopWatch?: () => void;
  private hostStamp = "";
  private pendingHost = false;
  private ingesting = false;
  private sourceStamp = "";
  private discoveryQueued = false;
  private canvasView: "app" | "site" | "design-system" = "app";
  changeRegister?: ReturnType<typeof changeRegister>;

  constructor(private projectDir: string, private adapter: FrameworkAdapter, agent: AgentAdapter = grokBuild) {
    const pkg = JSON.parse(fs.readFileSync(path.join(projectDir, "package.json"), "utf8"));
    this.name = pkg.name ?? path.basename(projectDir);
    this.repo = new Repo(projectDir);
    const stateDir = path.join(this.repo.gitDir, "cockpit");
    this.store = new Store(stateDir);
    const root = workspaceRoot(this.repo);
    this.worktree = path.join(root, "design");
    this.workspace = this.repo.appPath(this.worktree);
    this.variations = new VariationService({
      repo: this.repo,
      store: this.store,
      root,
      generatedFiles: adapter.generatedFiles,
      architecture: () => this.model,
      designSystem: () => this.designSystem,
      onChange: () => this.sync(),
    });
    prepareRenderWorkspace(this.repo, this.worktree, this.variations.line.current);
    const cacheDir = path.join(stateDir, "captures");
    this.previews = new PreviewService({ adapter, workspace: this.workspace, cacheDir, onChange: (s) => this.emit("preview", s) });
    const render = path.join(root, "render-0");
    const renderer = new PreviewService({ adapter, workspace: this.repo.appPath(render), cacheDir, harnessSource: this.workspace, onChange: () => {} });
    this.renderer = renderer;
    this.variationPreviews = new VariationPreviews(
      renderer,
      (revision) => {
        prepareRenderWorkspace(this.repo, render, revision);
        git(render, ["clean", "-fdq", "--", this.repo.repoFile(".cockpit/previews")]);
      },
      (s) => {
        this.rememberCapture(s);
        this.emit("preview", s);
      },
      () => this.model,
    );
    this.load();
    this.requests = new RequestService(
      {
        name: this.name,
        framework: this.adapter.id,
        projectDir,
        model: () => this.model,
        designSystem: () => this.designSystem,
        variations: this.variations,
        designWorkspace: () => this.workspace,
        workspaceRoot: () => root,
        previewState: (id) => this.all().find((p) => p.nodeId === id && (p.context ?? "isolated") === "isolated" && sameViewport(p.viewport ?? DEFAULT_VIEWPORT, DEFAULT_VIEWPORT)),
        renderPreview: (id, refresh) => this.renderPreview(id, refresh),
        imagePath: (name) => this.imagePath(name),
        reload: () => {
          this.load();
          this.emit("design", this.snapshot(true));
        },
        progress: () => this.emit("chat", this.requests.state()),
        ask: (_question: ChatQuestion) => this.emit("chat", this.requests.state()),
        report: () => {},
        focus: (id) => {
          this.focus = id;
          this.emit("chat", this.requests.state());
        },
      },
      this.store,
      () => this.variations.line.id,
      agent,
      root,
      () => this.resetIdleWorkspaces(),
    );
    this.load();
  }

  private focus?: string;

  private load() {
    const previousRevision = this.shown;
    const previousModel = this.model;
    const revision = this.variations.line.current;
    if (previousRevision && previousRevision !== revision && this.repo.tree(previousRevision) === this.repo.tree(revision)) {
      this.shown = revision;
      this.architectureDirty = false;
      this.previews.retargetRevision(revision);
      this.syncVariations();
      return;
    }
    if (previousRevision && previousRevision !== revision) prepareRenderWorkspace(this.repo, this.worktree, revision);
    this.shown = revision;
    this.readArchitecture(this.workspace, revision, previousRevision, previousModel);
  }

  private readArchitecture(dir: string, revision: string, previousRevision = "", previousModel?: ArchitectureModel) {
    const previous = previousModel ?? this.model;
    const metadata = readMetadata(dir);
    this.model = discoverArchitecture(fs.realpathSync(dir), this.adapter, metadata);
    this.model.nodes[this.model.rootId]!.name = this.name;
    if (previous) {
      const removed = Object.values(previous.nodes)
        .filter((node) => !node.id.startsWith("ds:") && node.id !== previous.rootId && !this.model.nodes[node.id] && (!node.parentId || node.parentId === previous.rootId || !!this.model.nodes[node.parentId]))
        .map((node) => usagePath(previous, node.id) || node.name);
      if (removed.length) this.model.warnings.push(`Removed: ${removed.join(", ")}`);
    }
    const architectureNodes = (model: ArchitectureModel) => Object.fromEntries(Object.entries(model.nodes).filter(([id]) => !id.startsWith("ds:")));
    this.architectureDirty = !previous || JSON.stringify({ rootId: previous.rootId, nodes: architectureNodes(previous), warnings: previous.warnings.filter((warning) => !warning.startsWith("Removed:")) }) !== JSON.stringify({ rootId: this.model.rootId, nodes: architectureNodes(this.model), warnings: this.model.warnings });
    this.loadDesignSystem();
    const previewModel = withLibraryNodes(this.model, this.designSystem);
    const previousPreview = previous ? withLibraryNodes(previous, this.designSystem) : undefined;
    const register = previousPreview && previousRevision && previousRevision !== revision
      ? this.repo.tree(previousRevision) === this.repo.tree(revision)
        ? undefined
        : changeRegister(this.repo.changedFiles(previousRevision, revision), this.repo.appRel, previousPreview, previewModel, dir)
      : undefined;
    this.changeRegister = register;
    const refresh = previous && previousRevision && previousRevision !== revision
      ? this.repo.tree(previousRevision) === this.repo.tree(revision)
        ? new Set<string>()
        : register?.refresh
      : undefined;
    this.previews.load(previewModel, revision, metadata.routeParams ?? {}, refresh, (id) => this.deferPreview(id));
    this.renderer.setModel(previewModel);
    this.renderer.setRouteParams(metadata.routeParams ?? {});
    this.variationPreviews.setModel();
    this.syncVariations();
  }

  private syncVariations() {
    this.variationPreviews.sync(
      this.variations.open().flatMap((v) => {
        const node = this.model.nodes[v.nodeId];
        return node && (v.status !== "building" || v.current !== v.baseline) ? [{ id: v.id, node, revision: v.current, state: v.state }] : [];
      }),
    );
  }

  private sync() {
    if (!this.model) return;
    const moved = this.shown !== this.variations.line.current;
    if (moved) this.load();
    else this.syncVariations();
    this.emit("design", this.snapshot(moved && this.architectureDirty));
    if (this.pendingHost) this.ingestExternal();
  }

  private stamp() {
    try {
      const branch = this.repo.branch();
      const head = this.repo.head();
      return `${branch}:${head}:${this.repo.worktreeTree(this.repo.dir, head)}`;
    } catch (error) {
      return `error:${error instanceof Error ? error.message : String(error)}`;
    }
  }

  watch() {
    this.stopWatch?.();
    this.hostStamp = this.stamp();
    this.stopWatch = watchHost(this.repo, () => this.ingestExternal());
  }

  ingestExternal() {
    if (!this.model || this.ingesting) return;
    if (this.variations.editingDesign()) {
      this.pendingHost = true;
      return;
    }
    this.ingesting = true;
    try {
      const stamp = this.stamp();
      if (stamp === this.hostStamp && !this.pendingHost) return;
      this.hostStamp = stamp;
      this.pendingHost = false;
      this.variations.refresh();
      this.load();
      this.emit("design", this.snapshot());
      void this.maybeDiscover(false);
    } catch (error) {
      this.variations.warning = error instanceof Error ? error.message : String(error);
      this.emit("design", this.snapshot());
    } finally {
      this.ingesting = false;
    }
  }

  snapshot(withArchitecture = this.architectureDirty) {
    const chat = this.requests.state();
    return {
      design: this.designState(),
      previews: this.all(),
      warning: this.variations.warning ?? this.model?.warnings[0],
      chat: { ...chat, focus: this.focus ?? chat.focus },
      designSystem: this.designSystem,
      changeRegister: this.changeRegister ? { foundations: this.changeRegister.foundations, components: this.changeRegister.components, helpers: this.changeRegister.helpers } : undefined,
      ...(withArchitecture ? { architecture: this.model } : {}),
    };
  }

  private rememberCapture(state: PreviewState) {
    if (!this.requests || state.status !== "ready" || !state.image || !state.nodeId.startsWith("variation:")) return;
    if ((state.context ?? "isolated") !== "isolated" || !isDefaultViewport(state.viewport ?? DEFAULT_VIEWPORT)) return;
    const variation = this.store.variation(state.nodeId.slice("variation:".length));
    if (!variation) return;
    if (variation.capture === state.image) return;
    this.variations.saveCapture(variation.explorationId, variation.id, state.image);
    if (this.store.decisionRecord(variation.explorationId)) this.emit("design", this.snapshot());
  }

  private designState() {
    const design = this.variations.state();
    if (!this.model) return design;
    for (const record of design.decisions) {
      const node = this.model.nodes[record.nodeId];
      if (!node) continue;
      for (const variation of record.variations) {
        if (variation.capture) continue;
        const recorded = this.store.variation(variation.id);
        const cached = this.previews.cachedAt(node, variation.commit, DEFAULT_VIEWPORT, recorded?.state) ?? this.renderer.cachedAt(node, variation.commit, DEFAULT_VIEWPORT, recorded?.state);
        if (!cached?.image) continue;
        this.variations.saveCapture(record.explorationId, variation.id, cached.image);
        variation.capture = cached.image;
      }
    }
    return design;
  }

  async chat(body: Record<string, unknown>) {
    this.focus = undefined;
    await this.requests.send({
      message: String(body.message ?? ""),
      scope: body.scope == null ? null : String(body.scope),
      kind: body.kind ? String(body.kind) : undefined,
      count: typeof body.count === "number" ? body.count : undefined,
      constraints: parseConstraints(body.constraints),
      state: optionalNodeState(body.state),
    });
    return this.requests.state();
  }

  stopChat() {
    return this.requests.stop();
  }

  continueChat() {
    return this.requests.continueQueue();
  }

  unqueueChat(id: string) {
    return this.requests.unqueue(id);
  }

  setSelection(id: string | null) {
    this.requests.setSelection(id);
  }

  setCanvasView(view: "app" | "site" | "design-system") {
    this.canvasView = view;
    this.previews.flush(view);
  }

  private deferPreview(id: string) {
    if (this.canvasView === "site") return true;
    return this.canvasView === "design-system" ? !id.startsWith("ds:") : id.startsWith("ds:");
  }

  call(name: string, args: Record<string, unknown> = {}) {
    return this.requests.call(name, args);
  }

  operations(): AgentTool[] {
    return this.requests.tools();
  }

  private async renderPreview(id: string, refresh: boolean): Promise<PreviewState> {
    if (refresh) this.retry(id);
    else if (!id.startsWith("variation:")) this.previews.request([id]);
    const started = Date.now();
    while (Date.now() - started < 60_000) {
      const state = this.all().find((p) => p.nodeId === id && (p.context ?? "isolated") === "isolated" && sameViewport(p.viewport ?? DEFAULT_VIEWPORT, DEFAULT_VIEWPORT));
      if (state && state.status !== "pending") return state;
      await new Promise((r) => setTimeout(r, 200));
    }
    return this.all().find((p) => p.nodeId === id && (p.context ?? "isolated") === "isolated" && sameViewport(p.viewport ?? DEFAULT_VIEWPORT, DEFAULT_VIEWPORT)) ?? { nodeId: id, status: "failed", reason: "The preview did not finish.", revision: this.variations.line.current };
  }

  private resetIdleWorkspaces() {
    const current = this.variations.line.current;
    prepareRenderWorkspace(this.repo, this.worktree, current);
    this.shown = current;
    if (this.model) {
      const previewModel = withLibraryNodes(this.model, this.designSystem);
      ensureGeneratedHarnesses(this.workspace, previewModel);
      this.previews.load(previewModel, current);
    }
  }

  refresh() {
    this.variations.refresh();
    this.load();
    this.hostStamp = this.stamp();
    this.pendingHost = false;
    return this.model;
  }

  startDiscovery() {
    void this.maybeDiscover(true);
  }

  private loadDesignSystem() {
    if (this.requests) ensureDesignSystemConfig(this.workspace, { agentAvailable: this.requests.state().available, model: this.model });
    this.designSystem = loadDesignSystemView(this.workspace, this.model);
    const nextStamp = sourceStamp(this.workspace);
    const filesChanged = !!this.sourceStamp && this.sourceStamp !== nextStamp;
    this.sourceStamp = nextStamp;
    if (this.model) {
      const library = withLibraryNodes(this.model, this.designSystem);
      for (const id of Object.keys(this.model.nodes)) {
        if (id.startsWith("ds:") && !library.nodes[id]) delete this.model.nodes[id];
      }
      Object.assign(this.model.nodes, library.nodes);
    }
    if (filesChanged && this.designSystem.setup === "ready") this.discoveryQueued = true;
  }

  private async maybeDiscover(startup: boolean) {
    if (!this.requests || this.requests.state().available === false || this.requests.state().running) return;
    const startupNeed = startup && needsDesignSystemDiscovery(this.workspace);
    if (!startupNeed && !this.discoveryQueued) return;
    this.discoveryQueued = false;
    try {
      await this.requests.send({
        message: startupNeed ? DESIGN_SYSTEM_SETUP_MESSAGE : DESIGN_SYSTEM_REFRESH_MESSAGE,
        scope: "ds:",
        kind: startupNeed ? "setup" : "refresh-design-system",
      });
    } catch {
      ensureDesignSystemConfig(this.workspace, { agentAvailable: false, model: this.model });
      this.loadDesignSystem();
      this.emit("design", this.snapshot(true));
    }
  }

  iconPath(file: string) {
    return iconFilePath(this.workspace, file);
  }

  all() {
    return [...this.previews.all(), ...this.variationPreviews.all()];
  }
  request(ids: string[], context: PreviewContext | string = "isolated", viewport: ViewportSize | string = DEFAULT_VIEWPORT) {
    const next = isPreviewContext(context) ? context : "isolated";
    const size = parseViewport(viewport);
    const nodes = ids.filter((id) => !id.startsWith("variation:"));
    const variations = ids.filter((id) => id.startsWith("variation:"));
    if (nodes.length) this.previews.request(nodes, next, size);
    if (variations.length) this.variationPreviews.request(variations, next, size);
  }
  retry(id: string, context: PreviewContext | string = "isolated", viewport: ViewportSize | string = DEFAULT_VIEWPORT) {
    const next = isPreviewContext(context) ? context : "isolated";
    const size = parseViewport(viewport);
    if (id.startsWith("variation:")) this.variationPreviews.retry(id, next, size);
    else this.previews.retry(id, next, size);
  }
  async live(id: string, context: PreviewContext | string = "isolated"): Promise<LivePreview> {
    const next = isPreviewContext(context) ? context : "isolated";
    this.variationPreviews.release();
    if (id.startsWith("variation:")) return this.variationPreviews.live(id, next);
    return this.previews.live(id, next);
  }
  async liveSite(): Promise<LivePreview> {
    this.variationPreviews.release();
    return this.previews.liveSite();
  }
  stopLive() {
    this.variationPreviews.release();
  }
  imagePath(name: string) {
    return this.previews.imagePath(name);
  }

  async action(name: string, body: { id?: string; target?: string; revision?: number } & ApplyOptions) {
    const v = this.variations;
    const id = String(body.id ?? "");
    switch (name) {
      case "undo":
        return { summary: v.undo(body.target || undefined) };
      case "redo":
        return { summary: v.redo(body.target || undefined) };
      case "choose":
        v.choose(id);
        return {};
      case "discard":
        v.discard(id);
        return {};
      case "archive":
        v.archive(id);
        return {};
      case "restore":
        v.restore(id);
        return {};
      case "history":
        return v.revisionHistory(body.id ? id : null);
      case "restore-revision":
        return { summary: v.restoreRevision(body.id ? id : null, Number(body.revision)) };
      case "preview-revision":
        return this.previewRevision(body.id ? id : null, Number(body.revision));
      case "preview-variation":
        return this.previewVariation(id);
      case "duplicate":
        return { id: v.duplicate(id).id };
      case "confirm-node":
      case "hide-node":
        return this.reviseMetadata(name, id);
      case "retry":
        if (!this.requests.state().available) throw new Error(this.requests.state().unavailable);
        v.retry(id);
        void this.requests.send({ message: "Retry this variation.", scope: variationKey(id) }).catch((error: Error) => this.emit("chat", { ...this.requests.state(), unavailable: error.message }));
        return {};
      case "apply": {
        const result = v.apply({ includeUncommitted: !!body.includeUncommitted, target: body.target === "original" || body.target === "current" ? body.target : undefined });
        if (result.status === "applied") this.hostStamp = this.stamp();
        return result;
      }
      case "details":
        return developerDetails(this.repo, this.store, this.variations, this.model, body.id ? String(body.id) : null);
      case "open-source": {
        const source = sourceFile(this.projectDir, this.workspace, this.model, this.variations, body.id ? String(body.id) : null);
        openSourceFile(source.file, source.line);
        return { file: source.file, line: source.line };
      }
      default:
        return null;
    }
  }

  private async previewRevision(id: string | null, revisionId: number) {
    const { revision, nodeId } = this.variations.historyRevision(id, revisionId);
    const previewId = nodeId && this.model.nodes[nodeId] ? nodeId : nodeId && isDesignSystemId(nodeId) ? null : Object.values(this.model.nodes).find((node) => node.type === "page")?.id;
    if (!previewId || !this.model.nodes[previewId]) throw new Error(nodeId && isDesignSystemId(nodeId) ? "This revision could not be previewed." : "Select a node to preview this revision.");
    const node = this.model.nodes[previewId]!;
    const recorded = id?.startsWith("variation:") ? this.variations.variation(id.slice("variation:".length)).state : "default";
    const cached = this.previews.cachedAt(node, revision.commit, DEFAULT_VIEWPORT, recorded) ?? this.renderer.cachedAt(node, revision.commit, DEFAULT_VIEWPORT, recorded);
    if (cached?.image) return { title: revision.summary, image: cached.image };
    const state = await this.variationPreviews.renderHistory(node, revision.commit, recorded);
    if (state.status === "ready" && state.image) return { title: revision.summary, image: state.image };
    throw new Error(state.reason ?? "This revision could not be previewed.");
  }

  private async previewVariation(id: string) {
    const variation = this.variations.variation(id);
    if (variation.cleaned) throw new Error("That variation can no longer be previewed.");
    const node = this.model.nodes[variation.nodeId];
    if (!node) throw new Error("That variation's node is no longer in the architecture.");
    const title = `${variation.letter}: ${variation.name}`;
    const cached = this.previews.cachedAt(node, variation.current, DEFAULT_VIEWPORT, variation.state) ?? this.renderer.cachedAt(node, variation.current, DEFAULT_VIEWPORT, variation.state);
    if (cached?.image) return { title, image: cached.image };
    const state = await this.variationPreviews.renderHistory(node, variation.current, variation.state);
    if (state.status === "ready" && state.image) return { title, image: state.image };
    throw new Error(state.reason ?? "This variation could not be previewed.");
  }

  private reviseMetadata(action: string, id: string) {
    const node = this.model.nodes[id];
    if (!node) throw new Error("That node is not in the architecture.");
    if (action === "confirm-node" && !node.uncertain) throw new Error("That relationship is already confirmed.");
    const opened = !this.variations.workspace(DESIGN);
    if (opened) this.variations.openEdit(DESIGN, id);
    const dir = this.variations.workspace(DESIGN)!;
    const current = readMetadata(dir);
    if (action === "confirm-node") writeMetadata(dir, { ...current, confirm: [...new Set([...(current.confirm ?? []), id])] });
    else writeMetadata(dir, { ...current, hide: [...new Set([...(current.hide ?? []), id])] });
    if (opened) this.variations.finishEdit(DESIGN, action === "confirm-node" ? `Confirm ${node.name}` : `Hide ${node.name}`);
    else {
      this.readArchitecture(dir, this.variations.line.current);
      this.emit("design", this.snapshot(true));
    }
    return {};
  }

  async close() {
    this.stopWatch?.();
    this.stopWatch = undefined;
    this.emit = () => {};
    await this.requests.close();
    this.variations.close();
    await Promise.all([this.previews.close(), this.variationPreviews.close()]);
    this.store.close();
  }
}
