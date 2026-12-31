import type { ArchitectureModel, ArchitectureNode } from "../architecture/types";
import { variationKey } from "../variations/types";
import { contextNode, parsePreviewKey, previewKey, type PreviewContext } from "./context";
import type { PreviewService } from "./service";
import type { LivePreview, PreviewState } from "./types";
import { DEFAULT_VIEWPORT, type ViewportSize } from "./viewport";
import type { NodeState } from "../variations/states";

export interface VariationJob {
  id: string;
  node: ArchitectureNode;
  revision: string;
  state: NodeState;
}

export class VariationPreviews {
  private states = new Map<string, PreviewState>();
  private jobs = new Map<string, VariationJob>();
  private queue: string[] = [];
  private running = false;
  private closed = false;
  private held = false;

  constructor(
    private renderer: PreviewService,
    private checkout: (revision: string) => void,
    private onChange: (state: PreviewState) => void,
    private model: () => ArchitectureModel,
  ) {}

  setModel() {
    this.renderer.setModel(this.model());
  }

  sync(jobs: VariationJob[]) {
    this.renderer.setModel(this.model());
    const next = new Map(jobs.map((j) => [variationKey(j.id), j]));
    for (const key of [...this.states.keys()]) {
      const { nodeId } = parsePreviewKey(key);
      const job = next.get(nodeId);
      if (!job) this.states.delete(key);
      else if (this.states.get(key)?.revision !== job.revision && key !== nodeId) this.states.delete(key);
    }
    this.jobs = next;
    this.queue = this.queue.filter((k) => next.has(parsePreviewKey(k).nodeId));
    for (const [key, job] of next) {
      const state = this.states.get(key);
      if (state?.revision === job.revision) continue;
      const cached = this.renderer.cachedAt(job.node, job.revision, DEFAULT_VIEWPORT, job.state);
      if (cached) {
        this.set({ ...cached, nodeId: key, context: "isolated", viewport: DEFAULT_VIEWPORT });
        continue;
      }
      this.set({ nodeId: key, context: "isolated", viewport: DEFAULT_VIEWPORT, status: "pending", image: state?.image, fidelity: state?.fidelity, revision: job.revision });
      if (!this.queue.includes(key)) this.queue.push(key);
    }
    void this.drain();
  }

  request(ids: string[], context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) {
    this.renderer.setModel(this.model());
    for (const id of ids) {
      const job = this.jobs.get(id);
      if (!job) continue;
      const key = previewKey(id, context, viewport);
      if (this.states.get(key)?.revision === job.revision && this.states.get(key)?.status !== "failed") continue;
      const subject = context === "isolated" ? job.node : contextNode(this.model(), job.node.id, context);
      if (!subject) {
        this.set({
          nodeId: id,
          context,
          viewport,
          status: "failed",
          fidelity: "unavailable",
          reason: context === "parent" ? "This node has no parent context." : "This node has no page context.",
          revision: job.revision,
        });
        continue;
      }
      const cached = this.renderer.cachedAt(subject, job.revision, viewport, job.state);
      if (cached) {
        this.set({ ...cached, nodeId: id, context, viewport });
        continue;
      }
      this.set({ nodeId: id, context, viewport, status: "pending", revision: job.revision });
      if (!this.queue.includes(key)) this.queue.push(key);
    }
    void this.drain();
  }

  retry(id: string, context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) {
    const job = this.jobs.get(id);
    if (!job || this.states.get(previewKey(id, context, viewport))?.status === "pending") return;
    const subject = context === "isolated" ? job.node : contextNode(this.model(), job.node.id, context);
    if (subject) this.renderer.forget(subject, job.revision, viewport, job.state);
    this.states.delete(previewKey(id, context, viewport));
    if (context === "isolated") {
      this.set({ nodeId: id, context, viewport, status: "pending", revision: job.revision });
      this.queue.push(previewKey(id, context, viewport));
      void this.drain();
      return;
    }
    this.request([id], context, viewport);
  }

  all() {
    return [...this.states.values()];
  }

  async live(id: string, context: PreviewContext = "isolated"): Promise<LivePreview> {
    const job = this.jobs.get(id);
    if (!job) return { revision: "", reason: "This variation is no longer available." };
    this.held = true;
    while (this.running && !this.closed) await new Promise((r) => setTimeout(r, 50));
    this.renderer.setModel(this.model());
    const subject = context === "isolated" ? job.node : contextNode(this.model(), job.node.id, context);
    if (!subject) {
      return { revision: job.revision, reason: context === "parent" ? "This node has no parent context." : "This node has no page context." };
    }
    return this.renderer.liveTarget(subject, job.revision, () => this.checkout(job.revision));
  }

  release() {
    if (!this.held) return;
    this.held = false;
    void this.drain();
  }

  async renderHistory(node: ArchitectureNode, revision: string, state: NodeState = "default") {
    this.held = true;
    while (this.running && !this.closed) await new Promise((r) => setTimeout(r, 50));
    try {
      this.renderer.setModel(this.model());
      return await this.renderer.renderAt(node, revision, () => this.checkout(revision), DEFAULT_VIEWPORT, state);
    } finally {
      this.held = false;
      void this.drain();
    }
  }

  private set(state: PreviewState) {
    const context = state.context ?? "isolated";
    const viewport = state.viewport ?? DEFAULT_VIEWPORT;
    this.states.set(previewKey(state.nodeId, context, viewport), { ...state, context, viewport });
    this.onChange({ ...state, context, viewport });
  }

  private async drain() {
    if (this.running || this.held) return;
    this.running = true;
    try {
      while (this.queue.length && !this.closed && !this.held) {
        const key = this.queue.shift()!;
        const { nodeId, context, viewport } = parsePreviewKey(key);
        const job = this.jobs.get(nodeId);
        if (!job) continue;
        const subject = context === "isolated" ? job.node : contextNode(this.model(), job.node.id, context);
        if (!subject) {
          this.set({
            nodeId,
            context,
            viewport,
            status: "failed",
            fidelity: "unavailable",
            reason: context === "parent" ? "This node has no parent context." : "This node has no page context.",
            revision: job.revision,
          });
          continue;
        }
        let state: PreviewState;
        try {
          state = await this.renderer.renderAt(subject, job.revision, () => this.checkout(job.revision), viewport, job.state);
        } catch (error) {
          state = { nodeId, context, viewport, status: "failed", fidelity: "unavailable", reason: (error as Error).message.split("\n")[0], revision: job.revision };
        }
        if (this.closed) return;
        if (this.jobs.get(nodeId)?.revision === job.revision) this.set({ ...state, nodeId, context, viewport });
      }
    } finally {
      this.running = false;
    }
  }

  async close() {
    this.closed = true;
    await this.renderer.close();
  }
}
