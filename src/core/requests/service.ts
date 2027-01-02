import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AGENT_INSTRUCTIONS, correctionInstructions, workerInstructions } from "../../agents/contract/instructions";
import type { AgentAdapter, AgentRunResult, AgentSession, ChatMessage, ChatQuestion, ChatState } from "../../agents/contract/types";
import { otherUsages, usagePath } from "../architecture/shared";
import type { ArchitectureModel } from "../architecture/types";
import { cockpitDir } from "../config";
import type { Store } from "../state/store";
import { variationKey } from "../variations/types";
import { CockpitError, DESIGN } from "../variations/service";
import { describeConstraints, parseConstraints, type ExplorationConstraints } from "./constraints";
import { describeNodeState, optionalNodeState, type NodeState } from "../variations/states";
import { AgentOperations } from "./operations";
import type { ActiveRequest, RequestHost, ScopeInfo } from "./types";
import { loadDesignSystemView } from "../design-system-canvas";
import { designSystemPath, designSystemScopeName, findContainer, isDesignSystemId } from "../design-system-types";

function usagesOf(model: ArchitectureModel, nodeId: string) {
  const usages = otherUsages(model, nodeId).map((usage) => ({ id: usage.id, name: usage.name, path: usagePath(model, usage.id) }));
  return usages.length ? usages : undefined;
}

export interface ChatInput {
  message: string;
  scope?: string | null;
  kind?: string;
  count?: number;
  constraints?: ExplorationConstraints;
  state?: NodeState;
}

interface QueuedChat extends ChatInput {
  id: string;
  name: string;
}

export class RequestService {
  private session: AgentSession | null = null;
  private request: ActiveRequest | null = null;
  private messages: ChatMessage[] = [];
  private question: ChatQuestion | null = null;
  private progressText?: string;
  private focusId?: string;
  private reportText?: { summary: string; detail?: string; scope?: string };
  private agentId: string | null = null;
  private briefed = false;
  private running = false;
  private workers: AgentSession[] = [];
  private unavailable?: string;
  private selected: string | null = null;
  private external: ActiveRequest | null = null;
  private idle?: ReturnType<typeof setTimeout>;
  private queued: QueuedChat[] = [];
  private paused = false;
  private apiKey = "";
  private chatSeq = 0;

  constructor(
    private host: RequestHost,
    private store: Store,
    private lineId: () => string,
    private adapter: AgentAdapter,
    private cwd: string,
    private resetWorkspaces: () => void = () => {},
  ) {
    this.restore();
    const ready = this.adapter.ready?.(this.host.projectDir);
    this.apiKey = ready?.apiKey ?? "";
    if (ready?.unavailable) this.unavailable = ready.unavailable;
  }

  state(): ChatState {
    const external = !!this.external;
    this.chatSeq += 1;
    return {
      available: !this.unavailable,
      unavailable: this.unavailable,
      running: this.running || external,
      external,
      progress: this.progressText,
      messages: this.messages,
      question: this.question ?? undefined,
      focus: this.focusId,
      working: this.working(),
      queued: this.queued.map((item) => ({ id: item.id, message: item.message, scope: item.name })),
      paused: this.paused,
      seq: this.chatSeq,
    };
  }

  setSelection(id: string | null) {
    this.selected = id;
  }

  tools() {
    return new AgentOperations(this.bind(), () => this.request ?? this.external, true).tools().map((tool) => ({
      ...tool,
      execute: (args: Record<string, unknown>) => this.call(tool.name, args),
    }));
  }

  async call(name: string, args: Record<string, unknown> = {}) {
    if (this.running) throw new CockpitError("busy", "Wait for the current cockpit request to finish, or stop it.");
    if (!this.external) this.beginExternal(typeof args.message === "string" ? args.message : "");
    else if (typeof args.message === "string" && args.message) this.external.message = args.message;
    this.armIdle();
    const tool = new AgentOperations(this.bind(), () => this.external, true).tools().find((item) => item.name === name);
    if (!tool) throw new CockpitError("not-found", "That operation is not in the agent contract.");
    try {
      const result = await tool.execute(args);
      if (name === "report_result") this.endExternal(true);
      else this.host.progress(this.progressText ?? "");
      return result ?? { ok: true };
    } catch (error) {
      this.host.progress(this.progressText ?? "");
      throw error;
    }
  }

  private working() {
    const request = this.request ?? this.external;
    if ((!this.running && !this.external) || !request) return undefined;
    const ids = new Set<string>();
    const scope = request.scope;
    if (scope.variationId) ids.add(variationKey(scope.variationId));
    else if (scope.nodeId) ids.add(scope.nodeId);
    else if (scope.kind === "design-system" && scope.id) ids.add(scope.id);
    if (this.focusId) ids.add(this.focusId);
    for (const target of request.opened) {
      const id = target === DESIGN ? (this.focusId ?? scope.nodeId) : variationKey(target);
      if (id) ids.add(id);
    }
    for (const id of request.created) ids.add(variationKey(id));
    return [...ids];
  }

  async send(input: ChatInput) {
    const message = input.message.trim();
    if (!message) throw new CockpitError("invalid", "Enter a design request.");
    if (this.unavailable) throw new CockpitError("unavailable", this.unavailable);
    const next = { ...input, message, constraints: parseConstraints(input.constraints), state: optionalNodeState(input.state) };
    if (this.running || this.external) {
      this.enqueue(next);
      return this.state();
    }
    this.paused = false;
    this.begin(next);
    return this.state();
  }

  unqueue(id: string) {
    this.queued = this.queued.filter((item) => item.id !== id);
    if (!this.queued.length) this.paused = false;
    this.persist();
    this.host.progress(this.progressText ?? "");
    return this.state();
  }

  continueQueue() {
    if (this.running || this.external || this.unavailable) return this.state();
    this.paused = false;
    this.drain();
    return this.state();
  }

  async stop() {
    if (this.external) {
      this.endExternal(false);
      return this.state();
    }
    if (!this.running) return this.state();
    await this.session?.cancel();
    await Promise.all(this.workers.map((worker) => worker.cancel()));
    return this.state();
  }

  async close() {
    if (this.external) this.endExternal(false);
    if (this.running) {
      await this.session?.cancel();
      await Promise.all(this.workers.map((worker) => worker.cancel()));
    }
    await Promise.all(this.workers.map((worker) => worker.dispose()));
    this.workers = [];
    await this.session?.dispose();
    this.session = null;
  }

  private beginExternal(message: string) {
    this.question = null;
    this.focusId = undefined;
    this.reportText = undefined;
    this.external = { id: randomUUID().slice(0, 8), message, scope: this.resolveScope(this.selected), state: this.scopeState(this.resolveScope(this.selected)), opened: new Set(), edited: new Set(), created: [], misses: new Map(), corrected: new Set() };
    this.progressText = "An external agent is working.";
    this.host.progress(this.progressText);
  }

  private endExternal(succeeded: boolean) {
    if (!this.external) return;
    const request = this.external;
    this.settle(request, succeeded);
    this.host.reload();
    if (succeeded && this.reportText?.summary) this.push({ role: "assistant", text: this.reportText.summary, detail: this.reportText.detail, scope: request.scope.name });
    else if (!succeeded) this.push({ role: "system", text: "The external agent stopped. The previous design is unchanged." });
    this.external = null;
    this.progressText = undefined;
    this.reportText = undefined;
    if (this.idle) clearTimeout(this.idle);
    this.idle = undefined;
    if (!succeeded) this.paused = this.queued.length > 0;
    else this.paused = false;
    this.persist();
    this.host.progress("");
    this.drain();
  }

  private armIdle() {
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => this.endExternal(false), 10 * 60_000);
  }

  private restore() {
    const saved = this.store.chat(this.lineId());
    this.agentId = saved.agentId;
    this.briefed = saved.briefed;
    this.messages = saved.messages as ChatMessage[];
    this.question = saved.question as ChatQuestion | null;
    this.queued = (saved.queue as QueuedChat[])
      .filter((item) => item && typeof item.id === "string" && typeof item.message === "string")
      .map((item) => ({ ...item, constraints: parseConstraints(item.constraints), state: optionalNodeState(item.state) }));
    this.paused = this.queued.length > 0;
  }

  private persist() {
    this.store.saveChat(this.lineId(), { agentId: this.agentId, briefed: this.briefed, messages: this.messages, question: this.question, queue: this.queued });
  }

  private enqueue(input: ChatInput) {
    const scope = this.resolveScope(input.scope ?? null);
    this.queued = [...this.queued, { id: randomUUID().slice(0, 8), message: input.message, scope: input.scope ?? null, kind: input.kind, count: input.count, constraints: input.constraints, state: input.state, name: scope.name }];
    this.persist();
    this.host.progress(this.progressText ?? "");
  }

  private begin(input: ChatInput) {
    this.question = null;
    this.focusId = undefined;
    this.reportText = undefined;
    const scope = this.resolveScope(input.scope ?? null);
    const request: ActiveRequest = { id: randomUUID().slice(0, 8), message: input.message, kind: input.kind, count: input.count, constraints: input.constraints, state: input.state ?? this.scopeState(scope), scope, opened: new Set(), edited: new Set(), created: [], misses: new Map(), corrected: new Set() };
    this.request = request;
    this.running = true;
    this.progressText = "Starting…";
    this.push({ role: "user", text: input.message, scope: scope.name });
    this.host.progress("Starting…");
    void this.run(request);
  }

  private scopeState(scope: ScopeInfo) {
    if (!scope.variationId) return undefined;
    return optionalNodeState(this.host.variations.variation(scope.variationId).state);
  }

  private drain() {
    if (this.paused || this.running || this.external || this.unavailable || !this.queued.length) return;
    const next = this.queued[0]!;
    this.queued = this.queued.slice(1);
    this.persist();
    this.begin(next);
  }

  private push(message: Omit<ChatMessage, "id">) {
    this.messages = [...this.messages, { ...message, id: randomUUID().slice(0, 8) }];
    this.persist();
    this.host.progress(this.progressText ?? "");
  }

  private resolveScope(scope: string | null): ScopeInfo {
    const model = this.host.model();
    if (scope && isDesignSystemId(scope)) return this.designSystemScope(scope);
    if (!scope || scope === model.rootId) return { id: model.rootId, kind: "application", nodeId: model.rootId, variationId: null, name: this.host.name };
    if (scope.startsWith("variation:")) {
      const variation = this.host.variations.variation(scope.slice("variation:".length));
      const node = model.nodes[variation.nodeId];
      return { id: scope, kind: "variation", nodeId: variation.nodeId, variationId: variation.id, name: `${variation.letter}: ${variation.name}`, source: node?.definition?.source, parent: node?.parentId ? model.nodes[node.parentId]?.name : undefined, otherUsages: usagesOf(model, variation.nodeId) };
    }
    const node = model.nodes[scope];
    if (!node) return { id: model.rootId, kind: "application", nodeId: model.rootId, variationId: null, name: this.host.name };
    return { id: node.id, kind: "node", nodeId: node.id, variationId: null, name: node.name, source: node.definition?.source, parent: node.parentId ? model.nodes[node.parentId]?.name : undefined, otherUsages: usagesOf(model, node.id) };
  }

  private designSystemScope(scope: string): ScopeInfo {
    const view = this.host.designSystem?.() ?? loadDesignSystemView(this.host.designWorkspace());
    const container = findContainer(view, scope);
    if (!container) return { id: "ds:", kind: "design-system", nodeId: null, variationId: null, name: "Design system", path: "", files: [], items: view.roots.map((item) => ({ id: item.id, label: item.label, kind: item.kind })) };
    const library = container.kind === "component" ? container.id : null;
    return {
      id: container.id,
      kind: "design-system",
      nodeId: library && this.host.model().nodes[library] ? library : null,
      variationId: null,
      name: designSystemScopeName(view, container.id),
      path: designSystemPath(container.id),
      source: container.source ? { file: container.source, line: 1 } : container.files[0] ? { file: container.files[0], line: 1 } : undefined,
      parent: container.path.includes("/") ? container.path.split("/").slice(0, -1).join("/") : undefined,
      files: container.files,
      items: container.children.map((item) => ({ id: item.id, label: item.label, kind: item.kind })),
    };
  }

  private async run(request: ActiveRequest) {
    const tools = new AgentOperations(this.bind(), () => this.request).tools();
    const before = new Set(Object.keys(this.host.model().nodes));
    let streamed = "";
    let outcome: "finished" | "cancelled" | "error" = "error";
    try {
      const session = await this.ensure(tools);
      const prompt = this.prompt(request);
      const result = await session.send(prompt, (event) => {
        if (event.type === "text") streamed += event.text;
        else {
          this.progressText = event.text;
          this.host.progress(event.text);
        }
      });
      if (session.id) {
        this.agentId = session.id;
        this.persist();
      }
      outcome = result.status;
      if (result.status === "finished") {
        await this.implementCreated(request);
        this.finishOpen(request, true);
        await this.correctMisses(request);
      }
      this.settle(request, result.status === "finished");
      this.host.reload();
      if (result.status === "cancelled") this.push({ role: "system", text: "Stopped. The previous design is unchanged." });
      else if (result.status === "error") this.push({ role: "system", text: result.message ?? "The agent could not finish this request." });
      else this.push({ role: "assistant", text: this.finishedSummary(request, streamed, result.message), detail: this.reportText?.detail });
      const reported = this.reportText?.scope;
      const added = Object.keys(this.host.model().nodes).filter((id) => !before.has(id));
      if (reported && this.host.model().nodes[reported]) this.select(reported);
      else if (result.status === "finished" && added.length) this.select(added.find((id) => this.host.model().nodes[id]?.type === "page") ?? added[0]!);
      else if (reported) this.select(reported);
    } catch (error) {
      this.settle(request, false);
      const message = error instanceof Error ? error.message : String(error);
      const rejected = this.adapter.failedAuth?.(message);
      if (rejected) this.unavailable = rejected;
      this.push({ role: "system", text: message });
    } finally {
      this.running = false;
      this.progressText = undefined;
      this.request = null;
      if (outcome !== "finished") this.paused = this.queued.length > 0;
      else this.paused = false;
      this.persist();
      this.host.progress("");
      this.host.reload();
      this.drain();
    }
  }

  private finishedSummary(request: ActiveRequest, streamed: string, resultMessage?: string) {
    const outcome = this.explorationOutcome(request);
    if (outcome) return outcome;
    return this.reportText?.summary || streamed.trim() || resultMessage || "Done.";
  }

  private explorationOutcome(request: ActiveRequest) {
    if (!request.created.length) return "";
    const items = request.created.flatMap((id) => {
      try {
        return [this.host.variations.variation(id)];
      } catch {
        return [];
      }
    });
    if (!items.length) return "";
    const ready = items.filter((variation) => variation.status === "candidate" || variation.status === "preferred");
    const failed = items.filter((variation) => variation.status === "failed");
    const readyText = ready.map((variation) => `${variation.letter}: ${variation.name}`).join(", ");
    const failedText = failed.map((variation) => `${variation.letter}: ${variation.name}${variation.reason ? ` (${variation.reason})` : ""}`).join("; ");
    if (ready.length && failed.length) return `${readyText} ${ready.length === 1 ? "is" : "are"} ready. ${failedText} failed.`;
    if (failed.length) return `${failedText} failed.`;
    if (ready.length === 1) return `${readyText} is ready.`;
    return `${readyText} are ready.`;
  }

  private select(id: string) {
    this.focusId = id;
    this.host.focus(id);
  }

  private bind(): RequestHost {
    return {
      ...this.host,
      progress: (text) => {
        this.progressText = text || undefined;
        this.host.progress(text);
      },
      ask: (question) => {
        this.question = question;
        this.persist();
        this.host.progress("");
      },
      report: (result) => {
        this.reportText = result;
      },
      focus: (id) => this.select(id),
    };
  }

  private pending(request: ActiveRequest) {
    return request.created
      .map((id) => {
        try {
          return this.host.variations.variation(id);
        } catch {
          return null;
        }
      })
      .filter((variation): variation is NonNullable<typeof variation> => !!variation && variation.status === "building");
  }

  private async implementCreated(request: ActiveRequest) {
    const pending = this.pending(request);
    if (!pending.length) return;
    this.progressText = pending.length === 1 ? `Building ${pending[0]!.letter}` : `Building ${pending.length} variations`;
    this.host.progress(this.progressText);
    await Promise.all(pending.map((variation) => this.implementVariation(request, variation)));
  }

  private remaining(request: ActiveRequest) {
    const targets = new Set([...request.edited, ...request.created]);
    const items: { target: string; files: string[]; label: string }[] = [];
    for (const target of targets) {
      if (request.corrected.has(target)) continue;
      if (target === DESIGN) {
        const files = request.misses.get(DESIGN) ?? [];
        if (files.length) items.push({ target, files, label: "the design" });
        continue;
      }
      try {
        const variation = this.host.variations.variation(target);
        if (variation.outOfScope.length) items.push({ target, files: variation.outOfScope, label: variation.letter });
      } catch {}
    }
    return items;
  }

  private async correctMisses(request: ActiveRequest) {
    const items = this.remaining(request);
    if (!items.length) return;
    this.progressText = items.length === 1 ? `Correcting ${items[0]!.label}` : `Correcting ${items.length} edits`;
    this.host.progress(this.progressText);
    await Promise.all(items.map((item) => this.correctTarget(request, item)));
  }

  private workerTools(request: ActiveRequest, assigned: string) {
    const allowed = new Set(["get_context", "get_architecture", "find_nodes", "get_node", "get_variation", "list_variations", "get_preview", "open_workspace", "finish_edit", "abandon_edit", "refresh_preview", "report_progress", "report_result"]);
    return new AgentOperations(this.bindWorker(), () => this.request).tools()
      .filter((tool) => allowed.has(tool.name))
      .map((tool) => {
        if (tool.name !== "open_workspace" && tool.name !== "finish_edit" && tool.name !== "abandon_edit") return tool;
        return {
          ...tool,
          execute: (args: Record<string, unknown>) => {
            const target = String(args.target ?? "");
            const id = !target || target === "design" || target === DESIGN ? DESIGN : target.startsWith("variation:") ? target.slice("variation:".length) : target;
            if (id !== assigned) throw new CockpitError("invalid", assigned === DESIGN ? "This correction can edit only the design line." : "This worker can edit only its assigned variation.");
            return tool.execute(args);
          },
        };
      });
  }

  private async correctTarget(request: ActiveRequest, item: { target: string; files: string[]; label: string }) {
    request.corrected.add(item.target);
    const tools = this.workerTools(request, item.target);
    let session: AgentSession | null = null;
    try {
      session = await this.adapter.start({ cwd: this.cwd, apiKey: this.apiKey || undefined, tools });
      this.workers.push(session);
      await session.send(`${correctionInstructions(item.target === DESIGN ? "design" : item.target, item.files)}\n\nRequest ${request.id}\nMessage: ${request.message}`, (event) => {
        if (event.type === "progress") {
          this.progressText = `${item.label}: ${event.text}`;
          this.host.progress(this.progressText);
        }
      });
    } catch {
    } finally {
      if (session) {
        this.workers = this.workers.filter((worker) => worker !== session);
        await session.dispose();
      }
    }
  }

  private bindWorker(): RequestHost {
    return {
      ...this.bind(),
      report: () => {},
      ask: () => {},
    };
  }

  private async implementVariation(request: ActiveRequest, variation: { id: string; letter: string; name: string; brief: string; nodeId: string; state: NodeState }) {
    const tools = this.workerTools(request, variation.id);
    let session: AgentSession | null = null;
    try {
      session = await this.adapter.start({ cwd: this.cwd, apiKey: this.apiKey || undefined, tools });
      this.workers.push(session);
      const send = session.send(`${workerInstructions(variation)}\n\nRequest ${request.id}\nMessage: ${request.message}${request.constraints ? `\nConstraints: ${JSON.stringify(request.constraints)}\n${describeConstraints(request.constraints)}` : ""}${variation.state !== "default" ? `\nState: ${variation.state}\n${describeNodeState(variation.state)}` : ""}`, (event) => {
        if (event.type === "progress") {
          this.progressText = `${variation.letter}: ${event.text}`;
          this.host.progress(this.progressText);
        }
      });
      const result = await this.waitForWorker(variation.id, session, send);
      if (result.status !== "finished" && this.host.variations.variation(variation.id).status === "building") {
        this.host.variations.fail(variation.id, result.status === "cancelled" ? "This request was stopped." : result.message ?? "This variation was not finished.");
      }
    } catch (error) {
      if (this.host.variations.variation(variation.id).status === "building") {
        this.host.variations.fail(variation.id, error instanceof Error ? error.message : "This variation was not finished.");
      }
    } finally {
      if (session) {
        this.workers = this.workers.filter((worker) => worker !== session);
        await session.dispose();
      }
    }
  }

  private waitForWorker(id: string, session: AgentSession, send: Promise<AgentRunResult>) {
    return new Promise<AgentRunResult>((resolve, reject) => {
      let settledAt = 0;
      const watch = setInterval(() => {
        try {
          const current = this.host.variations.variation(id);
          const open = !!this.host.variations.workspace(id);
          if (current.status !== "building" && !open) settledAt ||= Date.now();
          else settledAt = 0;
          if (settledAt && Date.now() - settledAt >= 8000) void session.cancel();
        } catch {}
      }, 400);
      void send.then(resolve, reject).finally(() => clearInterval(watch));
    });
  }

  private async ensure(tools: ReturnType<AgentOperations["tools"]>) {
    if (this.session) return this.session;
    const options = { cwd: this.cwd, apiKey: this.apiKey || undefined, tools };
    if (this.agentId) {
      try {
        this.session = await this.adapter.resume(this.agentId, options);
        if (this.session.id) {
          this.agentId = this.session.id;
          this.persist();
        }
        return this.session;
      } catch {
        this.agentId = null;
        this.briefed = false;
      }
    }
    this.session = await this.adapter.start(options);
    if (this.session.id) {
      this.agentId = this.session.id;
      this.persist();
    }
    return this.session;
  }

  private prompt(request: ActiveRequest) {
    const parts = [];
    if (!this.briefed) {
      parts.push(AGENT_INSTRUCTIONS);
      const agents = path.join(this.host.projectDir, "AGENTS.md");
      if (fs.existsSync(agents)) parts.push(`Host project instructions:\n${fs.readFileSync(agents, "utf8")}`);
      const local = path.join(cockpitDir(this.host.projectDir), "AGENTS.md");
      if (fs.existsSync(local)) parts.push(fs.readFileSync(local, "utf8"));
      this.briefed = true;
    }
    parts.push(
      [
        `Request ${request.id}`,
        `Scope: ${JSON.stringify(request.scope)}`,
        request.kind ? `Kind: ${request.kind}` : "",
        request.count ? `Count: ${request.count}` : "",
        request.constraints ? `Constraints: ${JSON.stringify(request.constraints)}` : "",
        request.constraints ? describeConstraints(request.constraints) ?? "" : "",
        request.state ? `State: ${request.state}` : "",
        request.state ? describeNodeState(request.state) ?? "" : "",
        `Message: ${request.message}`,
      ].filter(Boolean).join("\n"),
    );
    return parts.join("\n\n");
  }

  private finishOpen(request: ActiveRequest, succeeded: boolean) {
    for (const target of this.host.variations.openTargets()) {
      if (!request.opened.has(target) && target !== DESIGN) continue;
      try {
        if (succeeded) {
          this.host.variations.finishEdit(target, this.reportText?.summary || "Design change", request.id);
          const files = target === DESIGN
            ? this.host.variations.outOfScope(request.designNodeId ?? request.scope.nodeId, request.designFrom ?? this.host.variations.line.current, this.host.variations.line.current)
            : this.host.variations.variation(target).outOfScope;
          if (files.length) request.misses.set(target, files);
          else request.misses.delete(target);
        } else this.host.variations.abandonEdit(target, target === DESIGN ? undefined : "This request did not finish.");
      } catch {
        this.host.variations.abandonEdit(target, target === DESIGN ? undefined : "This request did not finish.");
      }
    }
  }

  private settle(request: ActiveRequest, succeeded: boolean) {
    this.finishOpen(request, succeeded);
    for (const v of this.host.variations.open()) {
      if (v.status === "building") this.host.variations.fail(v.id, succeeded ? "This variation was not finished." : "This request did not finish.");
    }
    if (succeeded && this.reportText?.summary) {
      for (const target of request.edited) {
        if (target !== DESIGN) this.host.variations.recordReport(target, this.reportText.summary);
      }
    }
    this.resetWorkspaces();
  }
}
