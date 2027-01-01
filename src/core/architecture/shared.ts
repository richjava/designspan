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

export function descendants(model: ArchitectureModel, nodeId: string): string[] {
  const ids: string[] = [];
  const walk = (id: string) => {
    const node = model.nodes[id];
    if (!node) return;
    ids.push(id);
    node.children.forEach(walk);
  };
  walk(nodeId);
  return ids;
}

export function historyNodeIds(model: ArchitectureModel, nodeId: string): string[] {
  const ids = new Set<string>();
  for (const usage of definitionUsages(model, nodeId)) {
    for (const id of descendants(model, usage.id)) ids.add(id);
  }
  return [...ids];
}

export function nodesForSourceFile(model: ArchitectureModel, file: string): string[] {
  return Object.values(model.nodes).filter((node) => node.definition?.source.file === file).map((node) => node.id);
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
