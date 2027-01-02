import type { ArchitectureModel, ArchitectureNode } from "../architecture/types";
import { posixPath } from "../platform";
import { importerFiles } from "./importers";

export type PreviewRefresh = Set<string> | "all";

const IGNORE = /^(?:\.next\/|next-env\.d\.ts$|\.cockpit\/(?:AGENTS\.md|architecture\.json|config\.json|design-system\.json)$|(?:^|\/)cockpit-preview\/)/;

function appFile(file: string, appRel: string) {
  const posix = posixPath(file);
  if (!appRel) return posix;
  if (posix === appRel) return "";
  const prefix = `${appRel}/`;
  return posix.startsWith(prefix) ? posix.slice(prefix.length) : null;
}

function ignored(file: string) {
  return !file || IGNORE.test(file) || file.endsWith(".md");
}

function globalFile(file: string) {
  const base = file.split("/").pop() ?? file;
  if (/\.(css|scss|sass|less)$/.test(file) && !/\.module\.(css|scss|sass|less)$/.test(file)) return true;
  if (/^(tailwind|postcss|next)\.config\./.test(base)) return true;
  if (base === "package.json" || /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/.test(file)) return true;
  return false;
}

function implementation(file: string) {
  return /\.(?:[cm]?[jt]sx?|css|scss|sass|less|json)$/.test(file);
}

function moduleCompanions(file: string) {
  const match = file.match(/^(.*)\.module\.(css|scss|sass|less)$/);
  if (!match) return [file];
  const stem = match[1]!;
  return [file, `${stem}.tsx`, `${stem}.ts`, `${stem}.jsx`, `${stem}.js`];
}

function harnessNames(node: ArchitectureNode) {
  const def = node.definition;
  if (!def) return [];
  const name = def.id.split("#")[1] ?? def.exportName;
  return [`.cockpit/previews/${def.source.file.replace(/\W+/g, "-")}-${name}.tsx`, `.cockpit/previews/${name}.tsx`];
}

function filesOf(node: ArchitectureNode) {
  return [...(node.definition?.source.file ? [node.definition.source.file] : []), ...harnessNames(node)];
}

function index(model: ArchitectureModel) {
  const map = new Map<string, string[]>();
  for (const node of Object.values(model.nodes)) {
    for (const file of filesOf(node)) {
      const list = map.get(file) ?? [];
      list.push(node.id);
      map.set(file, list);
    }
  }
  return map;
}

function ancestors(model: ArchitectureModel, id: string, into: Set<string>) {
  let node = model.nodes[id];
  while (node) {
    into.add(node.id);
    node = node.parentId ? model.nodes[node.parentId] : undefined;
  }
}

function layoutApplies(layoutRoute: string | undefined, pageRoute: string | undefined) {
  if (!pageRoute) return false;
  if (!layoutRoute || layoutRoute === "/") return true;
  return pageRoute === layoutRoute || pageRoute.startsWith(`${layoutRoute}/`);
}

function enclosingLayout(model: ArchitectureModel, id: string) {
  let node: ArchitectureNode | undefined = model.nodes[id];
  while (node) {
    if (node.type === "layout") return node;
    node = node.parentId ? model.nodes[node.parentId] : undefined;
  }
  return null;
}

function expand(model: ArchitectureModel, seeds: Iterable<string>) {
  const ids = new Set<string>();
  for (const id of seeds) {
    const node = model.nodes[id];
    if (!node) continue;
    const usages = node.definition ? Object.values(model.nodes).filter((candidate) => candidate.definition?.id === node.definition!.id) : [node];
    for (const usage of usages) {
      ids.add(usage.id);
      ancestors(model, usage.id, ids);
      const layout = enclosingLayout(model, usage.id);
      if (!layout) continue;
      ids.add(layout.id);
      for (const page of Object.values(model.nodes)) {
        if (page.type !== "page" || !layoutApplies(layout.route, page.route)) continue;
        ids.add(page.id);
        ancestors(model, page.id, ids);
      }
    }
  }
  return ids;
}

export function previewRefresh(changedFiles: string[], appRel: string, previous: ArchitectureModel, next: ArchitectureModel, workspace?: string): PreviewRefresh {
  if (!changedFiles.length) return new Set();
  const previousIndex = index(previous);
  const nextIndex = index(next);
  const seeds = new Set<string>();
  for (const raw of changedFiles) {
    const file = appFile(raw, appRel);
    if (file == null) return "all";
    if (ignored(file)) continue;
    if (globalFile(file)) return "all";
    const companions = moduleCompanions(file);
    const hits = companions.flatMap((name) => [...(previousIndex.get(name) ?? []), ...(nextIndex.get(name) ?? [])]);
    if (hits.length) {
      for (const id of hits) seeds.add(id);
      continue;
    }
    if (workspace) {
      const imported = importerFiles(workspace, companions).flatMap((name) => [...(previousIndex.get(name) ?? []), ...(nextIndex.get(name) ?? [])]);
      if (imported.length) {
        for (const id of imported) seeds.add(id);
        continue;
      }
    }
    if (implementation(file)) return "all";
  }
  const affected = expand(next, seeds);
  for (const id of expand(previous, seeds)) affected.add(id);
  return affected;
}
