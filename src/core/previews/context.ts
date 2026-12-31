import type { ArchitectureModel, ArchitectureNode } from "../architecture/types";
import { DEFAULT_VIEWPORT, isDefaultViewport, parseViewport, viewportKey, type ViewportSize } from "./viewport";

export type PreviewContext = "isolated" | "parent" | "page";

export const PREVIEW_CONTEXTS: PreviewContext[] = ["isolated", "parent", "page"];

export function isPreviewContext(value: unknown): value is PreviewContext {
  return value === "isolated" || value === "parent" || value === "page";
}

export function previewKey(nodeId: string, context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) {
  const base = context === "isolated" ? nodeId : `${nodeId}:${context}`;
  return isDefaultViewport(viewport) ? base : `${base}@${viewportKey(viewport)}`;
}

export function parsePreviewKey(key: string): { nodeId: string; context: PreviewContext; viewport: ViewportSize } {
  const at = key.lastIndexOf("@");
  let rest = key;
  let viewport = DEFAULT_VIEWPORT;
  if (at !== -1 && /^\d+x\d+$/.test(key.slice(at + 1))) {
    viewport = parseViewport(key.slice(at + 1));
    rest = key.slice(0, at);
  }
  if (rest.endsWith(":parent")) return { nodeId: rest.slice(0, -":parent".length), context: "parent", viewport };
  if (rest.endsWith(":page")) return { nodeId: rest.slice(0, -":page".length), context: "page", viewport };
  return { nodeId: rest, context: "isolated", viewport };
}

function nodeOf(model: ArchitectureModel, id: string) {
  return model.nodes[id];
}

export function pageNode(model: ArchitectureModel, nodeId: string): ArchitectureNode | null {
  let node = nodeOf(model, nodeId);
  while (node) {
    if (node.type === "page") return node;
    node = node.parentId ? nodeOf(model, node.parentId) : undefined;
  }
  return null;
}

export function parentContextNode(model: ArchitectureModel, nodeId: string): ArchitectureNode | null {
  const node = nodeOf(model, nodeId);
  if (!node) return null;
  const parent = node.parentId ? nodeOf(model, node.parentId) : undefined;
  if (parent && parent.type !== "application") return parent;
  if (node.type === "page" || node.type === "layout") {
    return Object.values(model.nodes).find((n) => n.type === "layout" && n.route === "/" && n.id !== node.id) ?? null;
  }
  return null;
}

export function contextNode(model: ArchitectureModel, nodeId: string, context: PreviewContext): ArchitectureNode | null {
  if (context === "isolated") return nodeOf(model, nodeId) ?? null;
  if (context === "parent") return parentContextNode(model, nodeId);
  return pageNode(model, nodeId) ?? (nodeOf(model, nodeId)?.type === "layout" ? nodeOf(model, nodeId)! : null);
}

export function availableContexts(model: ArchitectureModel, nodeId: string): PreviewContext[] {
  const contexts: PreviewContext[] = ["isolated"];
  if (parentContextNode(model, nodeId)) contexts.push("parent");
  if (contextNode(model, nodeId, "page")) contexts.push("page");
  return contexts;
}
