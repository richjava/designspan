import fs from "node:fs";
import path from "node:path";
import type { AgentTool } from "../../agents/contract/types";
import { harnessFor } from "../previews/service";
import type { PreviewState } from "../previews/types";
import { readMetadata, writeMetadata } from "../config";
import { otherUsages, usagePath } from "../architecture/shared";
import type { ArchitectureModel, ArchitectureNode } from "../architecture/types";
import { CockpitError, DESIGN, VariationService } from "../variations/service";
import { variationKey } from "../variations/types";
import type { ActiveRequest, RequestHost } from "./types";
import { optionalNodeState, parseNodeState } from "../variations/states";
import { summariseDesignSystem } from "../design-system";
import { loadDesignSystemView, summariseDesignSystemConfig } from "../design-system-canvas";
import { findContainer } from "../design-system-types";

const ASKED = /\b(choose|chose|go with|keep|pick|discard|remove|get rid|delete|reject)\b/i;
const ARCHIVE = /\b(archive|archived)\b/i;
const RESTORE = /\b(restore|unarchive|bring back|return)\b/i;

export class AgentOperations {
  constructor(private host: RequestHost, private request: () => ActiveRequest | null, private external = false) {}

  tools(): AgentTool[] {
    const str = (description: string, optional = false) => ({ type: "string" as const, optional, description });
    return [
      { name: "get_context", description: "Return the current request, selected scope, a project summary and the host design-system sources. Outside the cockpit, pass the designer's request as message.", parameters: { message: str("Designer's request when working outside the cockpit", true) }, execute: ({ message }) => this.context(message ? String(message) : undefined) },
      { name: "get_architecture", description: "Return the architecture tree.", parameters: {}, execute: () => this.tree(this.host.model()) },
      { name: "find_nodes", description: "Find nodes whose name, id or source file matches a query.", parameters: { query: str("Name, id or file fragment") }, execute: ({ query }) => this.find(String(query ?? "")) },
      { name: "get_node", description: "Return a node's source location, parent, children, other usages and preview status.", parameters: { id: str("Node id") }, execute: ({ id }) => this.node(String(id)) },
      { name: "get_variation", description: "Return a variation's status, brief and revisions.", parameters: { id: str("Variation id") }, execute: ({ id }) => this.variation(String(id)) },
      { name: "list_variations", description: "List open and archived variations, optionally for one node.", parameters: { nodeId: str("Node id", true) }, execute: ({ nodeId }) => this.host.variations.variations(nodeId ? String(nodeId) : undefined).filter((v) => v.status !== "discarded" && v.status !== "integrated" && v.status !== "rejected").map((v) => this.variationView(v)) },
      { name: "get_preview", description: "Return the latest preview of a node or variation.", parameters: { id: str("Node id or variation:<id>") }, execute: ({ id }) => this.preview(String(id), false) },
      { name: "open_workspace", description: "Open an edit workspace for the design line or a variation. Returns the absolute path to edit.", parameters: { target: str("design, a variation id, or variation:<id>"), nodeId: str("Node being changed", true) }, execute: ({ target, nodeId }) => this.open(String(target), nodeId ? String(nodeId) : undefined) },
      { name: "create_exploration", description: "Create an exploration and its variations for a page, layout, component or element. The whole application cannot be explored. Variations record the request state.", parameters: { nodeId: str("Node id"), brief: str("What the exploration is for"), names: { type: "strings", description: "Short name for each variation" }, briefs: { type: "strings", optional: true, description: "Optional brief for each variation" }, state: str("Secondary state for this exploration", true) }, execute: (args) => this.explore(args) },
      { name: "duplicate_variation", description: "Duplicate a variation and return the copy.", parameters: { id: str("Variation id"), name: str("Name for the copy", true) }, execute: ({ id, name }) => this.host.variations.duplicate(String(id), name ? String(name) : undefined) },
      { name: "finish_edit", description: "Save the open workspace as a revision. Returns out-of-scope and design-system files.", parameters: { target: str("The target passed to open_workspace"), summary: str("Short summary of the change") }, execute: ({ target, summary }) => this.finish(String(target), String(summary ?? "Design change")) },
      { name: "abandon_edit", description: "Discard the edits in an open workspace.", parameters: { target: str("The target passed to open_workspace"), reason: str("Why the edit was abandoned", true) }, execute: ({ target, reason }) => { this.host.variations.abandonEdit(this.target(String(target)), reason ? String(reason) : undefined); return { ok: true }; } },
      { name: "set_preview_harness", description: "Save a preview harness for a node on the design line.", parameters: { nodeId: str("Node id"), source: str("Harness module source") }, execute: ({ nodeId, source }) => this.harness(String(nodeId), String(source)) },
      { name: "update_node_metadata", description: "Hide, rename, include or confirm a node, reparent a node, or set sample parameters for a dynamic route.", parameters: { hide: { type: "strings", optional: true }, include: { type: "strings", optional: true }, confirm: { type: "strings", optional: true }, reparentId: str("Node id to move", true), reparent: str("New parent node id", true), renameId: str("Node id to rename", true), rename: str("New name", true), route: str("Dynamic route", true), params: str("JSON object of sample parameters", true) }, execute: (args) => this.metadata(args) },
      { name: "refresh_preview", description: "Re-render a preview and return the result.", parameters: { id: str("Node id or variation:<id>") }, execute: ({ id }) => this.preview(String(id), true) },
      { name: "undo", description: "Undo the last change on the design line or a variation.", parameters: { target: str("design or a variation id", true) }, execute: ({ target }) => ({ summary: this.host.variations.undo(target ? this.target(String(target)) : DESIGN) }) },
      { name: "redo", description: "Redo the last undone change.", parameters: { target: str("design or a variation id", true) }, execute: ({ target }) => ({ summary: this.host.variations.redo(target ? this.target(String(target)) : DESIGN) }) },
      { name: "choose_variation", description: "Choose a variation. Use only when this request asked for it.", parameters: { id: str("Variation id") }, execute: ({ id }) => this.decide("choose", String(id)) },
      { name: "discard_variation", description: "Discard a variation. Use only when this request asked for it.", parameters: { id: str("Variation id") }, execute: ({ id }) => this.decide("discard", String(id)) },
      { name: "archive_variation", description: "Archive a variation for later reference. Use only when this request asked for it.", parameters: { id: str("Variation id") }, execute: ({ id }) => this.decide("archive", String(id)) },
      { name: "restore_variation", description: "Restore an archived or discarded variation. Use only when this request asked for it.", parameters: { id: str("Variation id") }, execute: ({ id }) => this.decide("restore", String(id)) },
      { name: "report_progress", description: "Update the status shown for this request.", parameters: { text: str("Short progress update") }, execute: ({ text }) => { this.host.progress(String(text ?? "")); return { ok: true }; } },
      { name: "ask_designer", description: "Ask the designer a question with choices, then stop without editing.", parameters: { text: str("Question"), choices: { type: "strings", description: "Choice labels" }, ids: { type: "strings", optional: true, description: "Node or variation ids matching the choices" } }, execute: (args) => this.ask(args) },
      { name: "report_result", description: "Record the summary, resolved scope and any limitations.", parameters: { summary: str("What changed"), scope: str("Node or variation that was changed", true), detail: str("Technical detail", true) }, execute: (args) => { this.host.report({ summary: String(args.summary ?? ""), scope: args.scope ? String(args.scope) : undefined, detail: args.detail ? String(args.detail) : undefined }); return { ok: true }; } },
    ];
  }

  private active() {
    const request = this.request();
    if (!request) throw new CockpitError("idle", "No design request is running.");
    return request;
  }

  private target(value: string) {
    if (!value || value === "design" || value === DESIGN) return DESIGN;
    return value.startsWith("variation:") ? value.slice("variation:".length) : value;
  }

  private context(message?: string) {
    const request = this.active();
    if (message) request.message = message;
    const model = this.host.model();
    return {
      requestId: request.id,
      message: request.message,
      kind: request.kind,
      count: request.count,
      constraints: request.constraints,
      state: request.state,
      scope: request.scope,
      mode: this.external ? "external" : "cockpit",
      project: { name: this.host.name, framework: this.host.framework, root: this.host.projectDir },
      design: { branch: this.host.variations.line.sourceBranch, pending: this.host.variations.state().pending },
      designSystem: summariseDesignSystem(this.host.designWorkspace()),
      designSystemConfig: summariseDesignSystemConfig(this.host.designSystem?.() ?? loadDesignSystemView(this.host.designWorkspace())),
      designSystemScope: request.scope.kind === "design-system" ? findContainer(this.host.designSystem?.() ?? loadDesignSystemView(this.host.designWorkspace()), request.scope.id) : undefined,
      nodes: Object.keys(model.nodes).length,
    };
  }

  private tree(model: ArchitectureModel) {
    const walk = (id: string): unknown => {
      const node = model.nodes[id]!;
      return { id: node.id, name: node.name, type: node.type, uncertain: node.uncertain, children: node.children.map(walk) };
    };
    return walk(model.rootId);
  }

  private find(query: string) {
    const q = query.toLowerCase();
    return Object.values(this.host.model().nodes)
      .filter((n) => n.name.toLowerCase().includes(q) || n.id.toLowerCase().includes(q) || n.definition?.source.file.toLowerCase().includes(q))
      .slice(0, 20)
      .map((n) => ({ id: n.id, name: n.name, type: n.type, file: n.definition?.source.file, uncertain: n.uncertain }));
  }

  private node(id: string) {
    const node = this.host.model().nodes[id];
    if (!node) throw new CockpitError("not-found", "That node is not in the architecture.");
    const preview = this.host.previewState(id);
    const usages = otherUsages(this.host.model(), node.id).map((usage) => ({ id: usage.id, name: usage.name, path: usagePath(this.host.model(), usage.id) }));
    return { id: node.id, name: node.name, type: node.type, parentId: node.parentId, children: node.children, source: node.definition?.source, definition: node.definition?.id, route: node.route, uncertain: node.uncertain, otherUsages: usages, preview: preview && { status: preview.status, fidelity: preview.fidelity, reason: preview.reason } };
  }

  private variation(id: string) {
    const v = this.host.variations.variation(this.target(id));
    return { ...this.variationView(v), revisions: this.host.variations.revisions(v.id).map((r) => ({ summary: r.summary, commit: r.commit })) };
  }

  private variationView(v: { id: string; nodeId: string; letter: string; name: string; brief: string; status: string; parentId: string | null; outOfScope: string[]; designSystem: string[]; state?: string }) {
    return { id: v.id, nodeId: v.nodeId, letter: v.letter, name: v.name, brief: v.brief, status: v.status, parentId: v.parentId, outOfScope: v.outOfScope, designSystem: v.designSystem, state: parseNodeState(v.state) };
  }

  private open(target: string, nodeId?: string) {
    const request = this.active();
    const id = this.target(target);
    const scoped = id === DESIGN
      ? (request.scope.nodeId ?? (request.scope.kind === "design-system" && request.scope.id !== "ds:" ? request.scope.id : null))
      : this.host.variations.variation(id).nodeId;
    const node = nodeId ?? scoped;
    const focusId = node ?? (request.scope.kind === "design-system" ? request.scope.id : null);
    if (id === DESIGN && !request.designFrom) {
      request.designFrom = this.host.variations.line.current;
      request.designNodeId = node;
    }
    const dir = this.host.variations.openEdit(id, node);
    request.opened.add(id);
    request.edited.add(id);
    if (focusId) this.host.focus(id === DESIGN ? focusId : variationKeySafe(id, focusId));
    return { path: dir, target: id === DESIGN ? "design" : id };
  }

  private explore(args: Record<string, unknown>) {
    const names = Array.isArray(args.names) ? args.names.map(String) : [];
    const briefs = Array.isArray(args.briefs) ? args.briefs.map(String) : [];
    const request = this.active();
    const created = this.host.variations.createExploration(String(args.nodeId), String(args.brief ?? ""), names.map((name, i) => ({ name, brief: briefs[i] })), optionalNodeState(args.state) ?? request.state ?? "default");
    this.host.focus(String(args.nodeId));
    this.active().created.push(...created.variations.map((v) => v.id));
    return { explorationId: created.exploration.id, variations: created.variations.map((v) => this.variationView(v)) };
  }

  private finish(target: string, summary: string) {
    const request = this.active();
    const id = this.target(target);
    const result = this.host.variations.finishEdit(id, summary, request.id);
    request.opened.delete(id);
    const outOfScope = id === DESIGN
      ? this.host.variations.outOfScope(request.designNodeId ?? request.scope.nodeId, request.designFrom ?? result.commit, this.host.variations.line.current)
      : this.host.variations.variation(id).outOfScope;
    if (outOfScope.length) request.misses.set(id, outOfScope);
    else request.misses.delete(id);
    if (id === DESIGN) this.host.reload();
    return { ...result, outOfScope };
  }

  private decide(action: "choose" | "discard" | "archive" | "restore", id: string) {
    const message = this.active().message;
    if (action === "archive") {
      if (!ARCHIVE.test(message)) throw new CockpitError("not-asked", "Archive a variation only when the designer asked for that in this request.");
      this.host.variations.archive(this.target(id));
    } else if (action === "restore") {
      if (!RESTORE.test(message)) throw new CockpitError("not-asked", "Restore a variation only when the designer asked for that in this request.");
      this.host.variations.restore(this.target(id));
    } else {
      if (!ASKED.test(message)) throw new CockpitError("not-asked", "Choose or discard a variation only when the designer asked for that in this request.");
      if (action === "choose") this.host.variations.choose(this.target(id));
      else this.host.variations.discard(this.target(id));
    }
    return { ok: true };
  }

  private async harness(nodeId: string, source: string) {
    const node = this.needNode(nodeId);
    const file = harnessFor(this.host.designWorkspace(), node) ?? defaultHarness(node);
    const opened = !this.host.variations.workspace(DESIGN);
    if (opened) this.host.variations.openEdit(DESIGN, nodeId);
    const dir = this.host.variations.workspace(DESIGN)!;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), source);
    if (opened) this.host.variations.finishEdit(DESIGN, `Add preview harness for ${node.name}`, this.active().id);
    return { file };
  }

  private metadata(args: Record<string, unknown>) {
    const current = readMetadata(this.host.designWorkspace());
    const next = { ...current, hide: [...(current.hide ?? [])], include: [...(current.include ?? [])], confirm: [...(current.confirm ?? [])], rename: { ...(current.rename ?? {}) }, reparent: { ...(current.reparent ?? {}) }, routeParams: { ...(current.routeParams ?? {}) } };
    if (Array.isArray(args.hide)) next.hide = [...new Set([...next.hide, ...args.hide.map(String)])];
    if (Array.isArray(args.include)) next.include = [...new Set([...next.include, ...args.include.map(String)])];
    if (Array.isArray(args.confirm)) next.confirm = [...new Set([...next.confirm, ...args.confirm.map(String)])];
    if (args.renameId && args.rename) next.rename[String(args.renameId)] = String(args.rename);
    if (args.reparentId && args.reparent) next.reparent[String(args.reparentId)] = String(args.reparent);
    if (args.route && args.params) next.routeParams[String(args.route)] = JSON.parse(String(args.params));
    const opened = !this.host.variations.workspace(DESIGN);
    if (opened) this.host.variations.openEdit(DESIGN, null);
    writeMetadata(this.host.variations.workspace(DESIGN)!, next);
    if (opened) {
      this.host.variations.finishEdit(DESIGN, "Update architecture metadata", this.active().id);
      this.host.reload();
    }
    return next;
  }

  private async preview(id: string, refresh: boolean) {
    const state = await this.host.renderPreview(id, refresh);
    const image = state.image ? this.host.imagePath(state.image) : null;
    return { status: state.status, fidelity: state.fidelity, reason: state.reason, image };
  }

  private ask(args: Record<string, unknown>) {
    const labels = Array.isArray(args.choices) ? args.choices.map(String) : [];
    const ids = Array.isArray(args.ids) ? args.ids.map(String) : [];
    if (!labels.length) throw new CockpitError("invalid", "A question needs at least one choice.");
    this.host.ask({ text: String(args.text ?? ""), choices: labels.map((label, i) => ({ id: ids[i] ?? label, label })) });
    return { ok: true };
  }

  private needNode(id: string): ArchitectureNode {
    const node = this.host.model().nodes[id];
    if (!node?.definition) throw new CockpitError("not-found", "That node cannot have a preview harness.");
    return node;
  }
}

function variationKeySafe(target: string, nodeId: string) {
  return target === DESIGN ? nodeId : variationKey(target);
}

function defaultHarness(node: ArchitectureNode) {
  const name = node.definition!.id.split("#")[1]!;
  return `.cockpit/previews/${node.definition!.source.file.replace(/\W+/g, "-")}-${name}.tsx`;
}
