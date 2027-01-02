import type { ArchitectureModel } from "../../core/architecture/types";

export function sitePath(model: ArchitectureModel, selected: string | null): string {
  let id = selected;
  while (id) {
    const node = model.nodes[id];
    if (!node) break;
    if (node.route && !/\[[^\]]+\]/.test(node.route)) return node.route.startsWith("/") ? node.route : `/${node.route}`;
    id = node.parentId;
  }
  return "/";
}
