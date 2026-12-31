import type { ArchitectureModel, ArchitectureNode } from "./types";

export function definitionUsages(model: ArchitectureModel, nodeId: string): ArchitectureNode[] {
  const node = model.nodes[nodeId];
  const definitionId = node?.definition?.id;
  if (!definitionId) return node ? [node] : [];
  return Object.values(model.nodes).filter((candidate) => candidate.definition?.id === definitionId);
}

export function otherUsages(model: ArchitectureModel, nodeId: string): ArchitectureNode[] {
  return definitionUsages(model, nodeId).filter((node) => node.id !== nodeId);
}

export function usagePath(model: ArchitectureModel, nodeId: string): string {
  const labels: string[] = [];
  let node = model.nodes[nodeId];
  while (node && node.id !== model.rootId) {
    labels.push(node.name);
    node = node.parentId ? model.nodes[node.parentId] : undefined;
  }
  return labels.reverse().join(" › ");
}
