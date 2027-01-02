import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { ArchitectureModel, ArchitectureNode } from "../architecture/types";
import { posixPath } from "../platform";

export interface SiteUsageMark {
  tags: string[];
  id: string;
}

export interface SiteFileMarks {
  root?: string;
  usages: SiteUsageMark[];
}

export interface SiteMarks {
  files: Record<string, SiteFileMarks>;
}

export const definitionMark = (definitionId: string) => `def:${definitionId}`;

function fileMarks(marks: SiteMarks, file: string) {
  return (marks.files[file] ??= { usages: [] });
}

function addUsage(marks: SiteMarks, file: string, usage: SiteUsageMark) {
  const current = fileMarks(marks, file);
  if (current.usages.some((item) => item.id === usage.id && item.tags.join() === usage.tags.join())) return;
  current.usages.push(usage);
}

function importTags(source: string, file: string, node: ArchitectureNode) {
  const tags = new Set<string>([node.name]);
  if (node.definition?.exportName) tags.add(node.definition.exportName);
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith(".jsx") ? ts.ScriptKind.JSX : ts.ScriptKind.TSX);
  const exportName = node.definition?.exportName ?? node.name;
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) continue;
    const clause = stmt.importClause;
    if (clause.name && (exportName === "default" || node.name === clause.name.text)) tags.add(clause.name.text);
    const bindings = clause.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) {
      tags.add(`${bindings.name.text}.${exportName === "default" ? "default" : exportName}`);
      tags.add(`${bindings.name.text}.${node.name}`);
      continue;
    }
    for (const spec of bindings.elements) {
      const imported = (spec.propertyName ?? spec.name).text;
      if (imported === exportName || imported === node.name) tags.add(spec.name.text);
    }
  }
  return [...tags];
}

function parentFile(node: ArchitectureNode | undefined) {
  return node?.definition?.source.file;
}

export function siteMarks(workspace: string, model: ArchitectureModel): SiteMarks {
  const marks: SiteMarks = { files: {} };
  for (const node of Object.values(model.nodes)) {
    const file = node.definition?.source.file;
    if (!file) continue;
    if (node.type === "page" || node.type === "layout") fileMarks(marks, file).root = node.id;
    if (node.type === "component") fileMarks(marks, file).root ??= definitionMark(node.definition!.id);
  }
  for (const node of Object.values(model.nodes)) {
    if (!node.parentId) continue;
    const parent = model.nodes[node.parentId];
    const file = parentFile(parent);
    if (!parent || !file) continue;
    const full = path.join(workspace, file);
    const source = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
    const tags = source ? importTags(source, file, node) : [node.name];
    const pageParent = parent.type === "page" || parent.type === "layout";
    const id = pageParent || !node.definition ? node.id : definitionMark(node.definition.id);
    addUsage(marks, posixPath(file), { tags, id });
  }
  return marks;
}
