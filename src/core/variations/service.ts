import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { finishApply, prepareApply, type ApplyIntent } from "../../git/apply";
import type { Repo } from "../../git/repo";
import { MOUNTED, prepareEditWorkspace, scopedGeneratedFiles } from "../../git/workspace";
import { historyNodeIds, nodesForSourceFile } from "../architecture/shared";
import type { ArchitectureModel } from "../architecture/types";
import { containerFiles, containersForFile, findContainer, flattenContainers, historyContainerIds, isDesignSystemId, type DesignSystemView } from "../design-system-types";
import { gitLines } from "../platform";
import type { DesignLine, Store } from "../state/store";
import { openDesignLine, syncLineRefs } from "./design-line";
import {
  OPEN_STATUSES,
  TRANSITIONS,
  type ApplyOptions,
  type ApplyResult,
  type DecisionVariation,
  type DesignState,
  type HistoryState,
  type Revision,
  type RevisionHistory,
  type StatusChange,
  type Variation,
  type VariationStatus,
} from "./types";
import { parseNodeState, type NodeState } from "./states";

export class CockpitError extends Error {
  constructor(readonly code: string, message: string, readonly files: string[] = []) {
    super(message);
  }
}

export const DESIGN = "design";

interface Edit {
  dir: string;
  appDir: string;
  from: string;
  nodeId: string | null;
}

export interface VariationServiceOptions {
  repo: Repo;
  store: Store;
  root: string;
  generatedFiles?: string[];
  architecture: () => ArchitectureModel | undefined;
  designSystem?: () => DesignSystemView | undefined;
  onChange?: () => void;
}

const id = () => randomUUID().slice(0, 8);
const SHARED_STYLE = /(^|\/)(globals?|theme|tokens|variables)\.(css|scss|sass|less)$|(^|\/)tailwind\.config\./;
const TOKEN_MODULE = /(^|\/)(theme|tokens)\.(ts|js|mjs|cjs)$/;
const DESIGN_SYSTEM_DIR = /(^|\/)((src\/)?components\/ui|(src\/)?design-system)\//;
const DESIGN_SYSTEM_CONFIG = /(^|\/)(postcss\.config\.[cm]?[jt]s|components\.json|design-system\.json)$/;

export function isDesignSystemFile(file: string) {
  return SHARED_STYLE.test(file) || TOKEN_MODULE.test(file) || DESIGN_SYSTEM_DIR.test(file) || DESIGN_SYSTEM_CONFIG.test(file);
}

export function letterFor(n: number): string {
  return (n >= 26 ? letterFor(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));
}

export class VariationService {
  line: DesignLine;
  warning?: string;
  private edits = new Map<string, Edit>();
  private repo: Repo;
  private store: Store;

  constructor(private options: VariationServiceOptions) {
    this.repo = options.repo;
    this.store = options.store;
    this.recoverApply();
    const opened = openDesignLine(this.repo, this.store);
    this.line = opened.line;
    this.warning = opened.warning;
    this.recover();
  }

  private undoable() {
    const ids = new Set<string>();
    const current = this.store.revision(this.line.revisionId!);
    for (let r = current; r && !r.boundary; r = r.previous === null ? null : this.store.revision(r.previous)) for (const e of r.effects) ids.add(e.id);
    for (let r = current && this.store.nextRevision(current.id); r; r = this.store.nextRevision(r.id)) for (const e of r.effects) ids.add(e.id);
    return ids;
  }

  private recover() {
    const kept = this.undoable();
    for (const v of this.store.variations(this.line.id)) {
      if (v.cleaned) continue;
      if ((v.status === "discarded" || v.status === "integrated") && !kept.has(v.id)) {
        this.cleanup(v);
      } else if (!this.repo.ref(v.current)) {
        this.store.saveVariation({ ...v, status: "failed", reason: "This variation's saved work is missing." });
      } else {
        const flags = this.flags(v, v.current);
        let next = { ...v, ...flags };
        if (v.status === "building") next = { ...next, status: "failed", reason: "Work on this variation was interrupted." };
        else if (v.status === "preferred") next = { ...next, status: "candidate" };
        if (next.status !== v.status || next.reason !== v.reason || next.outOfScope.join("\0") !== v.outOfScope.join("\0") || next.designSystem.join("\0") !== v.designSystem.join("\0")) {
          this.store.saveVariation(next);
        }
      }
    }
    this.refreshDecisions();
    this.syncRefs();
  }

  private cleanup(v: Variation) {
    this.repo.deleteRef(this.ref(`variations/${v.id}`));
    for (const r of this.store.revisions(v.id)) this.repo.deleteRef(this.ref(`revisions/${r.id}`));
    this.store.saveVariation({ ...v, cleaned: true });
  }

  private ref(name: string) {
    return `refs/cockpit/${this.line.id}/${name}`;
  }

  private refs = new Map<string, string>();

  private hold(name: string, commit: string) {
    const ref = this.ref(name);
    if (this.refs.get(ref) === commit) return;
    this.repo.setRef(ref, commit);
    this.refs.set(ref, commit);
  }

  private syncRefs() {
    for (const row of gitLines(this.repo.run("for-each-ref", "--format=%(refname) %(objectname)", this.ref("")))) {
      const [name, sha] = row.split(" ");
      this.refs.set(name!, sha!);
    }
    this.holdAll();
  }

  private holdAll() {
    this.hold("base", this.line.base);
    this.hold("snapshot", this.line.snapshot);
    this.hold("design", this.line.current);
    const owners = [this.line.id];
    for (const v of this.store.variations(this.line.id)) {
      if (v.cleaned || (v.status === "failed" && !this.repo.ref(v.current))) continue;
      this.hold(`variations/${v.id}`, v.current);
      owners.push(v.id);
    }
    for (const owner of owners) for (const r of this.store.revisions(owner)) this.hold(`revisions/${r.id}`, r.commit);
  }

  private changed() {
    this.options.onChange?.();
  }

  refresh() {
    if (this.edits.has(DESIGN)) throw new CockpitError("busy", "Wait for the current change to finish before refreshing.");
    if (this.repo.assertUsable() !== this.line.sourceBranch) {
      this.warning = `You switched away from ${this.line.sourceBranch}. The cockpit is still showing that design.`;
      return;
    }
    const opened = openDesignLine(this.repo, this.store);
    this.line = opened.line;
    this.warning = opened.warning;
    this.refs.clear();
    this.syncRefs();
  }

  private saveLine(line: DesignLine) {
    this.store.saveDesignLine(line);
    this.line = line;
  }

  private saveVariation(v: Variation) {
    this.store.saveVariation(v);
  }

  private commitState<T>(fn: () => T): T {
    const before = this.line;
    let result: T;
    try {
      result = this.store.transaction(fn);
    } catch (error) {
      this.line = before;
      throw error;
    }
    this.holdAll();
    this.refreshDecisions();
    this.changed();
    return result;
  }

  variation(vid: string) {
    const v = this.store.variation(vid);
    if (!v || v.lineId !== this.line.id) throw new CockpitError("not-found", "That variation no longer exists.");
    return v;
  }

  variations(nodeId?: string) {
    return this.store.variations(this.line.id).filter((v) => !v.cleaned && (!nodeId || v.nodeId === nodeId));
  }

  open(nodeId?: string) {
    return this.variations(nodeId).filter((v) => OPEN_STATUSES.includes(v.status));
  }

  private move(v: Variation, to: VariationStatus, reason: string | null = null): Variation {
    if (!TRANSITIONS[v.status].includes(to)) throw new CockpitError("invalid-state", `Variation ${v.letter} is ${v.status} and cannot become ${to}.`);
    const next = { ...v, status: to, reason };
    this.saveVariation(next);
    return next;
  }

  private owner(target: string) {
    if (target === DESIGN) return { owner: this.line.id, current: this.line.current, revisionId: this.line.revisionId! };
    const v = this.variation(target);
    if (v.cleaned || !OPEN_STATUSES.includes(v.status)) throw new CockpitError("invalid-state", `Variation ${v.letter} is ${v.status}.`);
    return { owner: v.id, current: v.current, revisionId: v.revisionId, variation: v };
  }

  private setCurrent(target: string, revisionId: number) {
    const commit = this.store.revision(revisionId)!.commit;
    if (target === DESIGN) this.saveLine({ ...this.line, current: commit, revisionId });
    else {
      const v = this.variation(target);
      this.saveVariation({ ...v, current: commit, revisionId, capture: v.current === commit ? v.capture : null, ...this.flags(v, commit) });
    }
  }

  private record(target: string, commit: string, summary: string, extra: { requestId?: string; effects?: StatusChange[]; nodeId?: string | null } = {}) {
    const o = this.owner(target);
    const rid = this.store.addRevision(o.owner, commit, summary, { previous: o.revisionId, ...extra });
    this.setCurrent(target, rid);
    return rid;
  }

  outOfScope(nodeId: string | null, from: string, to: string) {
    const model = this.options.architecture();
    const node = nodeId ? model?.nodes[nodeId] : undefined;
    if (!model || !node || node.id === model.rootId) return [];
    const inside = new Set<string>();
    const walk = (nid: string) => {
      const n = model.nodes[nid];
      if (!n) return;
      if (n.definition) inside.add(n.definition.source.file);
      n.children.forEach(walk);
    };
    walk(node.id);
    return this.repo.changedFiles(from, to).filter((f) => !this.cockpitFile(f) && (SHARED_STYLE.test(f) || !inside.has(this.appSource(f))));
  }

  designSystem(from: string, to: string) {
    return this.repo.changedFiles(from, to).filter((f) => !this.cockpitFile(f) && isDesignSystemFile(f));
  }

  private cockpitFile(file: string) {
    return file === ".cockpit" || file.startsWith(".cockpit/") || file.includes("/.cockpit/");
  }

  private appSource(file: string) {
    if (!this.repo.appRel) return file;
    return file.startsWith(`${this.repo.appRel}/`) ? file.slice(this.repo.appRel.length + 1) : file;
  }

  private flags(v: Pick<Variation, "nodeId" | "baseline">, commit: string) {
    return { outOfScope: this.outOfScope(v.nodeId, v.baseline, commit), designSystem: this.designSystem(v.baseline, commit) };
  }

  createExploration(nodeId: string, brief: string, items: { name: string; brief?: string }[], state: NodeState = "default") {
    if (!items.length) throw new CockpitError("invalid", "An exploration needs at least one variation.");
    const model = this.options.architecture();
    const node = model?.nodes[nodeId];
    if (model && !node) throw new CockpitError("not-found", "That node is not in the architecture.");
    if (model && node?.id === model.rootId) throw new CockpitError("invalid", "An exploration needs a page, layout or component.");
    const baseline = this.line.current;
    const exploration = { id: id(), lineId: this.line.id, nodeId, brief, baseline, state: parseNodeState(state) };
    return this.commitState(() => {
      this.store.addExploration(exploration);
      const created = items.map((item) => this.createVariation({ explorationId: exploration.id, nodeId, letter: this.nextLetter(nodeId), name: item.name, brief: item.brief ?? brief, baseline, current: baseline, parentId: null, status: "building", state: exploration.state }));
      return { exploration, variations: created };
    });
  }

  private nextLetter(nodeId: string) {
    const open = this.open(nodeId);
    let n = 0;
    const used = new Set(open.map((v) => v.letter));
    while (used.has(letterFor(n))) n++;
    return letterFor(n);
  }

  private createVariation(v: Pick<Variation, "explorationId" | "nodeId" | "letter" | "name" | "brief" | "baseline" | "current" | "parentId" | "status" | "state">) {
    const vid = id();
    const revisionId = this.store.addRevision(vid, v.current, v.parentId ? "Duplicated" : "Created", { boundary: true });
    const full: Variation = { ...v, id: vid, lineId: this.line.id, revisionId, reason: null, report: null, capture: null, ...this.flags(v, v.current), cleaned: false };
    this.saveVariation(full);
    return full;
  }

  duplicate(vid: string, name?: string) {
    const v = this.variation(vid);
    if (v.status !== "candidate") throw new CockpitError("invalid-state", `Variation ${v.letter} needs to be ready before it can be duplicated.`);
    return this.commitState(() =>
      this.createVariation({ explorationId: v.explorationId, nodeId: v.nodeId, letter: this.nextLetter(v.nodeId), name: name ?? `${v.name} copy`, brief: v.brief, baseline: v.baseline, current: v.current, parentId: v.id, status: "candidate", state: v.state }),
    );
  }

  openEdit(target: string, nodeId: string | null = null) {
    if (this.edits.has(target)) throw new CockpitError("busy", "Another change is already in progress here.");
    const o = this.owner(target);
    if (o.variation && o.variation.status !== "building") this.commitState(() => this.move(o.variation!, "building"));
    const used = new Set([...this.edits.values()].map((e) => e.dir));
    let n = 0;
    while (used.has(path.join(this.options.root, `edit-${n}`))) n++;
    const dir = path.join(this.options.root, `edit-${n}`);
    prepareEditWorkspace(this.repo, dir, o.current);
    const worktree = fs.realpathSync(dir);
    this.edits.set(target, { dir: worktree, appDir: this.repo.appPath(worktree), from: o.current, nodeId: o.variation?.nodeId ?? nodeId });
    this.changed();
    return this.edits.get(target)!.appDir;
  }

  finishEdit(target: string, summary: string, requestId?: string) {
    const edit = this.edits.get(target);
    if (!edit) throw new CockpitError("not-open", "No edit is open for this target.");
    const tree = this.repo.worktreeTree(edit.dir, edit.from, [...MOUNTED, ...scopedGeneratedFiles(this.repo, this.options.generatedFiles)]);
    const protectedFiles = this.repo.changedFiles(edit.from, this.repo.commitTree(tree, edit.from, "check")).filter((f) => f === ".git" || f.startsWith(".git/") || f.split("/").includes(".git") || f === "node_modules" || f.startsWith("node_modules/"));
    if (protectedFiles.length) throw new CockpitError("protected", "This change touches files the cockpit protects.", protectedFiles);
    const o = this.owner(target);
    let commit = o.current;
    if (tree !== this.repo.tree(edit.from)) {
      commit = this.repo.commitTree(tree, edit.from, summary);
      if (o.current !== edit.from) {
        const merged = this.repo.merge(edit.from, o.current, commit);
        if (!merged) throw new CockpitError("conflict", "This changed while the edit was in progress.");
        commit = this.repo.commitTree(merged, o.current, summary);
      }
    }
    this.edits.delete(target);
    return this.commitState(() => {
      if (commit !== o.current) this.record(target, commit, summary, { requestId, nodeId: target === DESIGN ? edit.nodeId : null });
      if (o.variation) this.move(this.variation(target), "candidate");
      const variation = o.variation ? this.variation(target) : null;
      return {
        commit,
        saved: commit !== o.current,
        outOfScope: variation ? variation.outOfScope : this.outOfScope(edit.nodeId, edit.from, commit),
        designSystem: variation ? variation.designSystem : this.designSystem(edit.from, commit),
      };
    });
  }

  abandonEdit(target: string, reason?: string) {
    const edit = this.edits.get(target);
    this.edits.delete(target);
    if (target === DESIGN) return this.changed();
    const v = this.variation(target);
    if (v.status !== "building") return;
    this.commitState(() => {
      const hasWork = this.store.revision(v.revisionId)!.previous !== null || v.parentId !== null;
      if (reason || !hasWork) this.move(v, "failed", reason ?? "This variation was not finished.");
      else this.move(v, "candidate");
    });
    if (edit) this.repo.worktree(edit.dir, edit.from);
  }

  fail(vid: string, reason: string) {
    this.abandonEdit(vid, reason);
  }

  retry(vid: string) {
    const v = this.variation(vid);
    if (v.status !== "failed") throw new CockpitError("invalid-state", `Variation ${v.letter} has not failed.`);
    if (!this.repo.ref(v.current)) throw new CockpitError("missing", "This variation's saved work is missing.");
    this.commitState(() => this.move(v, "building"));
  }

  choose(vid: string) {
    const v = this.variation(vid);
    if (this.edits.has(DESIGN)) throw new CockpitError("busy", "Wait for the current change to finish before choosing.");
    if (v.status !== "candidate") throw new CockpitError("invalid-state", `Variation ${v.letter} is not ready to choose.`);
    this.store.recordDecision(v.id, "selected", v.current);
    const preferred = this.move(v, "preferred");
    const merged = this.repo.mergeResult(v.baseline, this.line.current, v.current);
    if ("conflicts" in merged) {
      this.move(preferred, "candidate");
      throw new CockpitError("conflict", `Variation ${v.letter} conflicts with later changes to the design.`, merged.conflicts);
    }
    const commit = merged.tree === this.repo.tree(this.line.current) ? this.line.current : this.repo.commitTree(merged.tree, this.line.current, `Choose ${v.letter}: ${v.name}`);
    const others = this.open(v.nodeId).filter((o) => o.id !== v.id && o.status !== "building");
    const effects: StatusChange[] = [{ id: v.id, from: "candidate", to: "integrated" }, ...others.map((o) => ({ id: o.id, from: o.status, to: "discarded" as const }))];
    this.commitState(() => {
      this.move(preferred, "integrated");
      for (const o of others) {
        this.move(o, "discarded", o.reason);
        this.store.recordDecision(o.id, "cleared", o.current);
      }
      this.store.recordDecision(v.id, "integrated", commit);
      this.record(DESIGN, commit, `Chose ${v.letter}: ${v.name}`, { effects, nodeId: v.nodeId });
    });
  }

  discard(vid: string) {
    const v = this.variation(vid);
    this.commitState(() => {
      this.move(v, "discarded", v.reason);
      this.store.recordDecision(v.id, "discarded", v.current);
    });
  }

  archive(vid: string) {
    const v = this.variation(vid);
    if (v.status !== "candidate") throw new CockpitError("invalid-state", `Variation ${v.letter} needs to be ready before it can be archived.`);
    this.commitState(() => {
      this.move(v, "archived");
      this.store.recordDecision(v.id, "archived", v.current);
    });
  }

  restore(vid: string) {
    const v = this.variation(vid);
    if (v.cleaned) throw new CockpitError("not-found", "That variation can no longer be restored.");
    this.commitState(() => {
      const restored = this.move(this.freeLetter(v), "candidate", v.reason);
      if (v.reason) this.saveVariation({ ...restored, status: "failed" });
      this.store.recordDecision(v.id, "restored", v.current);
    });
  }

  revisionHistory(id: string | null, nodeIds: string[] = []): RevisionHistory {
    const target = this.historyTarget(id);
    const owner = target === DESIGN ? this.line.id : this.variation(target).id;
    const currentId = target === DESIGN ? this.line.revisionId! : this.variation(target).revisionId;
    const scope = target === DESIGN ? this.historyScope(id, nodeIds) : [];
    const stored = this.store.revisions(owner).filter((revision) => !scope.length || this.revisionInScope(revision, scope));
    const currentVisible = scope.length ? this.currentScopedRevision(stored, scope) : currentId;
    const revisions = stored.map((revision) => ({
      id: revision.id,
      summary: revision.summary,
      current: revision.id === currentVisible,
      abandoned: revision.abandoned,
    })).reverse();
    const listed = (status: VariationStatus) => target === DESIGN
      ? this.variations().filter((v) => v.status === status && (!scope.length || scope.includes(v.nodeId))).map((v) => ({ id: v.id, letter: v.letter, name: v.name, capture: v.capture ?? undefined, revisionId: v.revisionId }))
      : [];
    return { target, revisions, discarded: listed("discarded"), archived: listed("archived") };
  }

  restoreRevision(id: string | null, revisionId: number) {
    const target = this.historyTarget(id);
    if (this.edits.has(target)) throw new CockpitError("busy", "Wait for the current change to finish before restoring.");
    const revision = this.store.revision(revisionId);
    const owner = target === DESIGN ? this.line.id : this.variation(target).id;
    if (!revision || revision.owner !== owner) throw new CockpitError("not-found", "That revision is no longer available.");
    const current = this.owner(target);
    const nodeId = target === DESIGN ? this.selectedNodeId(id) : null;
    if (nodeId) {
      const files = this.inScopeFiles(this.historyScope(nodeId));
      const tree = this.repo.replaceFiles(this.repo.tree(current.current), revision.commit, files);
      if (tree === this.repo.tree(current.current)) throw new CockpitError("nothing", "This design is already showing.");
      const commit = this.repo.commitTree(tree, current.current, `Restored: ${revision.summary}`);
      this.commitState(() => this.record(DESIGN, commit, `Restored: ${revision.summary}`, { nodeId }));
      return revision.summary;
    }
    if (revision.commit === current.current) throw new CockpitError("nothing", "This design is already showing.");
    this.commitState(() => this.record(target, revision.commit, `Restored: ${revision.summary}`));
    return revision.summary;
  }

  historyRevision(id: string | null, revisionId: number) {
    const target = this.historyTarget(id);
    const revision = this.store.revision(revisionId);
    const owner = target === DESIGN ? this.line.id : this.variation(target).id;
    if (!revision || revision.owner !== owner) throw new CockpitError("not-found", "That revision is no longer available.");
    const nodeId = target === DESIGN ? this.selectedNodeId(id) : this.variation(target).nodeId;
    return { target, revision, nodeId };
  }

  private historyTarget(id: string | null) {
    if (!id) return DESIGN;
    if (id.startsWith("variation:")) return id.slice("variation:".length);
    try {
      this.variation(id);
      return id;
    } catch {
      return DESIGN;
    }
  }

  private selectedNodeId(id: string | null) {
    if (!id || id.startsWith("variation:")) return null;
    if (isDesignSystemId(id)) {
      if (id === "ds:") return null;
      const view = this.options.designSystem?.();
      if (view && findContainer(view, id)) return id;
      return this.options.architecture()?.nodes[id] ? id : null;
    }
    const model = this.options.architecture();
    return model?.nodes[id] ? id : null;
  }

  private historyScope(id: string | null, nodeIds: string[] = []) {
    const nodeId = this.selectedNodeId(id);
    if (nodeId && isDesignSystemId(nodeId)) {
      const view = this.options.designSystem?.();
      const ids = view ? historyContainerIds(view, nodeId) : [nodeId];
      return this.relatedHistoryIds(ids.length ? ids : [nodeId]);
    }
    const model = this.options.architecture();
    if (model && nodeId) return this.relatedHistoryIds(historyNodeIds(model, nodeId));
    return nodeIds;
  }

  private relatedHistoryIds(ids: string[]) {
    const model = this.options.architecture();
    const view = this.options.designSystem?.();
    const out = new Set(ids);
    for (const id of ids) {
      const source = model?.nodes[id]?.definition?.source.file;
      if (source && view) {
        for (const container of flattenContainers(view)) {
          if (container.kind === "component" && (container.source === source || container.files.includes(source))) out.add(container.id);
        }
      }
      const container = view ? findContainer(view, id) : null;
      const librarySource = container?.kind === "component" ? (container.source ?? container.files[0]) : undefined;
      if (librarySource && model) {
        for (const node of Object.values(model.nodes)) {
          if (node.definition?.source.file === librarySource) out.add(node.id);
        }
      }
    }
    return [...out];
  }

  private revisionNodes(revision: Revision) {
    if (revision.nodeId) return this.relatedHistoryIds([revision.nodeId]);
    const model = this.options.architecture();
    const view = this.options.designSystem?.();
    if ((!model && !view) || revision.previous === null) return [];
    const previous = this.store.revision(revision.previous);
    if (!previous) return [];
    const nodes = new Set<string>();
    for (const file of this.repo.changedFiles(previous.commit, revision.commit)) {
      const source = this.appSource(file);
      if (model) for (const nodeId of nodesForSourceFile(model, source)) nodes.add(nodeId);
      if (view) for (const containerId of containersForFile(view, source)) nodes.add(containerId);
    }
    return this.relatedHistoryIds([...nodes]);
  }

  private revisionInScope(revision: Revision, scope: string[]) {
    return this.revisionNodes(revision).some((nodeId) => scope.includes(nodeId));
  }

  private inScopeFiles(scope: string[]) {
    const model = this.options.architecture();
    const view = this.options.designSystem?.();
    const files = new Set<string>();
    for (const nodeId of scope) {
      const file = model?.nodes[nodeId]?.definition?.source.file;
      if (file) files.add(this.repo.repoFile(file));
      const container = view ? findContainer(view, nodeId) : null;
      if (!container) continue;
      for (const item of containerFiles(container)) files.add(this.repo.repoFile(item));
    }
    return [...files];
  }

  private filesMatch(from: string, to: string, files: string[]) {
    if (!files.length) return from === to;
    const changed = new Set(this.repo.changedFiles(from, to));
    return files.every((file) => !changed.has(file));
  }

  private currentScopedRevision(revisions: Revision[], scope: string[]) {
    const files = this.inScopeFiles(scope);
    const visible = new Set(revisions.map((revision) => revision.id));
    for (let revision = this.store.revision(this.line.revisionId!); revision; revision = revision.previous === null ? null : this.store.revision(revision.previous)) {
      if (visible.has(revision.id) && this.filesMatch(revision.commit, this.line.current, files)) return revision.id;
    }
    return null;
  }

  private freeLetter(v: Variation) {
    return this.open(v.nodeId).some((o) => o.id !== v.id && o.letter === v.letter) ? { ...v, letter: this.nextLetter(v.nodeId) } : v;
  }

  reject(vid: string) {
    const v = this.variation(vid);
    this.commitState(() => {
      this.move(v, "rejected");
      this.store.recordDecision(v.id, "rejected", v.current);
    });
  }

  recordReport(vid: string, report: string) {
    const v = this.store.variation(vid);
    if (!v || v.lineId !== this.line.id || !report) return;
    this.saveVariation({ ...v, report });
    this.refreshDecisions();
  }

  saveCapture(explorationId: string, variationId: string, capture: string) {
    const variation = this.store.variation(variationId);
    if (variation && variation.lineId === this.line.id && variation.capture !== capture) this.saveVariation({ ...variation, capture });
    const record = this.store.decisionRecord(explorationId);
    if (!record) return;
    const current = record.variations.find((v) => v.id === variationId);
    if (!current || current.capture === capture) return;
    this.store.saveDecisionRecord({
      ...record,
      variations: record.variations.map((v) => (v.id === variationId ? { ...v, capture } : v)),
    });
  }

  decisions(nodeId?: string) {
    return this.store.decisionRecords(this.line.id).filter((record) => !nodeId || record.nodeId === nodeId);
  }

  private refreshDecisions() {
    const grouped = new Map<string, Variation[]>();
    for (const v of this.store.variations(this.line.id)) {
      const list = grouped.get(v.explorationId) ?? [];
      list.push(v);
      grouped.set(v.explorationId, list);
    }
    for (const [explorationId, variations] of grouped) {
      if (variations.some((v) => OPEN_STATUSES.includes(v.status))) {
        if (this.store.decisionRecord(explorationId)) this.store.deleteDecisionRecord(explorationId);
        continue;
      }
      const exploration = this.store.exploration(explorationId);
      if (!exploration) continue;
      const previous = this.store.decisionRecord(explorationId);
      const chosen = variations.find((v) => v.status === "integrated") ?? null;
      const snapshot: DecisionVariation[] = variations.map((v) => {
        const earlier = previous?.variations.find((item) => item.id === v.id);
        return {
          id: v.id,
          letter: v.letter,
          name: v.name,
          brief: v.brief,
          status: v.status,
          report: v.report ?? earlier?.report,
          capture: v.capture ?? (earlier?.commit === v.current ? earlier.capture : undefined),
          commit: v.current,
        };
      });
      this.store.saveDecisionRecord({
        id: previous?.id ?? explorationId,
        explorationId,
        lineId: this.line.id,
        nodeId: exploration.nodeId,
        brief: exploration.brief,
        baseline: exploration.baseline,
        outcome: chosen ? `Chose ${chosen.letter}: ${chosen.name}` : variations.some((v) => v.status === "archived") ? "Archived" : "Discarded",
        chosenId: chosen?.id ?? null,
        variations: snapshot,
      });
    }
  }

  private history(revisionId: number): HistoryState {
    const r = this.store.revision(revisionId)!;
    const next = this.store.nextRevision(revisionId);
    const canUndo = !r.boundary && r.previous !== null;
    return { canUndo, canRedo: !!next, undoLabel: canUndo ? r.summary : undefined, redoLabel: next?.summary };
  }

  private applyEffects(effects: StatusChange[], reverse: boolean) {
    for (const e of effects) {
      const v = this.store.variation(e.id);
      if (!v || v.cleaned) continue;
      const [from, to] = reverse ? [e.to, e.from] : [e.from, e.to];
      if (v.status !== from) continue;
      this.saveVariation({ ...(OPEN_STATUSES.includes(to) ? this.freeLetter(v) : v), status: to });
      this.store.recordDecision(v.id, reverse ? "undone" : "redone", v.current);
    }
  }

  undo(target: string = DESIGN) {
    if (this.edits.has(target)) throw new CockpitError("busy", "Wait for the current change to finish before undoing.");
    const r = this.store.revision(this.owner(target).revisionId)!;
    if (r.boundary || r.previous === null) throw new CockpitError("nothing", "There is nothing to undo.");
    this.commitState(() => {
      this.applyEffects(r.effects, true);
      this.setCurrent(target, r.previous!);
    });
    return r.summary;
  }

  redo(target: string = DESIGN) {
    if (this.edits.has(target)) throw new CockpitError("busy", "Wait for the current change to finish before redoing.");
    const next = this.store.nextRevision(this.owner(target).revisionId);
    if (!next) throw new CockpitError("nothing", "There is nothing to redo.");
    this.commitState(() => {
      this.applyEffects(next.effects, false);
      this.setCurrent(target, next.id);
    });
    return next.summary;
  }

  revisions(target: string = DESIGN): Revision[] {
    return this.store.revisions(target === DESIGN ? this.line.id : this.variation(target).id);
  }

  pendingChanges() {
    if (this.repo.tree(this.line.current) === this.repo.tree(this.line.snapshot)) return [];
    const list: string[] = [];
    for (let r = this.store.revision(this.line.revisionId!); r && !r.boundary; r = r.previous === null ? null : this.store.revision(r.previous)) {
      const prev = r.previous === null ? null : this.store.revision(r.previous);
      if (!prev || prev.commit !== r.commit) list.unshift(r.summary);
    }
    return list.length ? list : ["Design changes"];
  }

  apply(options: ApplyOptions = {}): ApplyResult {
    if (this.edits.has(DESIGN)) return { status: "failed", message: "Wait for the current change to finish before applying." };
    const changes = this.pendingChanges();
    if (options.target === "current") {
      const other = this.store.designLine(this.repo.branch());
      if (other && other.id !== this.line.id) return { status: "failed", message: `${other.sourceBranch} already has its own design. Commit to ${this.line.sourceBranch} instead.` };
    }
    if (!changes.length) return { status: "nothing" };
    const message = changes.length === 1 ? `Design: ${changes[0]}` : `Apply design changes\n\n${changes.map((c) => `- ${c}`).join("\n")}`;
    try {
      const prepared = prepareApply(this.repo, {
        lineId: this.line.id,
        sourceBranch: this.line.sourceBranch,
        base: this.line.base,
        snapshot: this.line.snapshot,
        design: this.line.current,
        message,
        scratch: path.join(this.options.root, "apply"),
        options,
      });
      if ("result" in prepared) return prepared.result;
      this.store.setIntent("apply", prepared.intent);
      this.completeApply(prepared.intent);
      this.changed();
      return { status: "applied", branch: prepared.intent.branch, changes: changes.length };
    } catch (error) {
      const intent = this.store.intent<ApplyIntent>("apply");
      if (intent && this.repo.ref(`refs/heads/${intent.branch}`) === intent.head) this.store.clearIntent("apply");
      return { status: "failed", message: (error as Error).message };
    }
  }

  private recoverApply() {
    const intent = this.store.intent<ApplyIntent>("apply");
    if (!intent) return;
    if (this.repo.ref(`refs/heads/${intent.branch}`) !== intent.commit) return this.store.clearIntent("apply");
    this.line = this.store.designLineById(intent.lineId)!;
    this.completeApply(intent);
  }

  private completeApply(intent: ApplyIntent) {
    finishApply(this.repo, intent);
    const live = intent.before !== undefined;
    const snapshot = live ? this.repo.snapshot(intent.commit) : intent.commit;
    const branch = live && !this.store.designLine(intent.branch) ? intent.branch : this.line.sourceBranch;
    this.store.transaction(() => {
      const revisionId = this.store.addRevision(this.line.id, snapshot, `Committed to ${intent.branch}`, { previous: this.line.revisionId, boundary: true });
      this.saveLine({ ...this.line, sourceBranch: branch, base: intent.commit, snapshot, current: snapshot, revisionId });
      this.store.clearIntent("apply");
    });
    syncLineRefs(this.repo, this.line);
    this.refs.clear();
    this.syncRefs();
    this.warning = undefined;
  }

  state(): DesignState {
    const editing = [...this.edits.entries()].filter(([t]) => t === DESIGN).map(([, e]) => e.nodeId ?? "app");
    return {
      branch: this.line.sourceBranch,
      revision: this.line.current,
      pending: this.pendingChanges().length,
      history: this.history(this.line.revisionId!),
      editing,
      decisions: this.decisions(),
      variations: this.open().map((v) => ({
        id: v.id, nodeId: v.nodeId, letter: v.letter, name: v.name, brief: v.brief, parentId: v.parentId, status: v.status,
        reason: v.reason ?? undefined, outOfScope: v.outOfScope, designSystem: v.designSystem, revision: v.current, history: this.history(v.revisionId), state: v.state,
      })),
    };
  }

  editingDesign() {
    return this.edits.has(DESIGN);
  }

  openTargets() {
    return [...this.edits.keys()];
  }

  workspace(target: string) {
    return this.edits.get(target)?.appDir;
  }

  close() {
    for (const target of [...this.edits.keys()]) this.abandonEdit(target, target === DESIGN ? undefined : "Work on this variation was interrupted.");
  }
}
