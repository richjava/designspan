import fs from "node:fs";
import path from "node:path";
import type { ArchitectureModel } from "./architecture/types";
import type { Store } from "./state/store";
import type { Revision } from "./variations/types";
import { DESIGN, VariationService } from "./variations/service";
import { commandAvailable, insidePath, launchDetached, openPathCommand } from "./platform";
import type { Repo } from "../git/repo";

const DIFF_LIMIT = 80_000;

export interface DeveloperDetails {
  source?: { file: string; line: number };
  canOpen: boolean;
  files: string[];
  diff: string;
  branches: { source: string; current: string };
  refs: { name: string; commit: string }[];
  log: { id: number; summary: string; commit: string; current: boolean }[];
}

export function developerDetails(repo: Repo, store: Store, variations: VariationService, model: ArchitectureModel, id: string | null): DeveloperDetails {
  const target = resolveTarget(variations, id);
  const nodeId = target.kind === "variation" ? variations.variation(target.id).nodeId : target.id;
  const node = nodeId ? model.nodes[nodeId] : undefined;
  const source = node?.definition?.source;
  const from = target.kind === "variation" ? variations.variation(target.id).baseline : variations.line.snapshot;
  const to = target.kind === "variation" ? variations.variation(target.id).current : variations.line.current;
  const files = from === to ? [] : repo.changedFiles(from, to).filter((file) => !file.startsWith(".cockpit/"));
  const diff = files.length ? clip(repo.diff(from, to)) : "";
  const revisionId = target.kind === "variation" ? variations.variation(target.id).revisionId : variations.line.revisionId!;
  return {
    source,
    canOpen: !!source,
    files,
    diff,
    branches: { source: variations.line.sourceBranch, current: repo.branch() },
    refs: [
      { name: `refs/cockpit/${variations.line.id}/design`, commit: short(variations.line.current) },
      ...(target.kind === "variation" ? [{ name: `refs/cockpit/${variations.line.id}/variations/${target.id}`, commit: short(to) }] : []),
    ],
    log: lineage(store, revisionId).map((revision, index, list) => ({ id: revision.id, summary: revision.summary, commit: short(revision.commit), current: index === list.length - 1 })),
  };
}

export function sourceFile(projectDir: string, designDir: string, model: ArchitectureModel, variations: VariationService, id: string | null) {
  const details = sourceOf(model, variations, id);
  if (!details) throw new Error("That node has no source file.");
  const relative = details.file;
  if (relative.includes("..") || path.isAbsolute(relative)) throw new Error("That source file is outside the project.");
  const host = path.resolve(projectDir, relative);
  const design = path.resolve(designDir, relative);
  const file = inside(projectDir, host) && fs.existsSync(host) ? host : inside(designDir, design) && fs.existsSync(design) ? design : null;
  if (!file) throw new Error("That source file is not in the project.");
  return { file, line: details.line };
}

export function openSourceFile(file: string, line: number, launch: (command: string, args: string[]) => void = launchEditor) {
  for (const command of ["cursor", "code"]) {
    if (available(command)) {
      launch(command, ["-g", `${file}:${line}`]);
      return;
    }
  }
  const fallback = openPathCommand(file);
  launch(fallback.command, fallback.args);
}

function resolveTarget(variations: VariationService, id: string | null) {
  if (!id) return { kind: "design" as const, id: DESIGN };
  if (id.startsWith("variation:")) return { kind: "variation" as const, id: id.slice("variation:".length) };
  try {
    variations.variation(id);
    return { kind: "variation" as const, id };
  } catch {
    return { kind: "node" as const, id };
  }
}

function sourceOf(model: ArchitectureModel, variations: VariationService, id: string | null) {
  if (!id) return undefined;
  const nodeId = id.startsWith("variation:") ? variations.variation(id.slice("variation:".length)).nodeId : (() => {
    try {
      return variations.variation(id).nodeId;
    } catch {
      return id;
    }
  })();
  return model.nodes[nodeId]?.definition?.source;
}

function lineage(store: Store, revisionId: number) {
  const list: Revision[] = [];
  for (let revision = store.revision(revisionId); revision; revision = revision.previous === null ? null : store.revision(revision.previous)) list.unshift(revision);
  return list;
}

function short(commit: string) {
  return commit.slice(0, 7);
}

function clip(diff: string) {
  return diff.length > DIFF_LIMIT ? `${diff.slice(0, DIFF_LIMIT)}\n…` : diff;
}

function inside(root: string, file: string) {
  return insidePath(root, file);
}

function available(command: string) {
  return commandAvailable(command);
}

function launchEditor(command: string, args: string[]) {
  launchDetached(command, args);
}
