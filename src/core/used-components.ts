import fs from "node:fs";
import path from "node:path";
import type { ArchitectureModel } from "./architecture/types";

export interface UsedComponent {
  name: string;
  exportName: string;
  source: string;
}

const SKIP_DIR = new Set(["node_modules", ".git", ".next", "dist", "coverage", ".cockpit", ".scratch", "cockpit-preview"]);
const SOURCE = /\.(tsx|jsx|ts|js)$/;
const ROUTE_FILE = /(^|\/)((src\/)?app\/.*\/(page|layout)|(src\/)?app\/(page|layout)|(src\/)?pages\/.+)\.(tsx|jsx|ts|js)$/;
const PREVIEW_FILE = /(^|\/)cockpit-preview\//;
const NON_VISUAL = /(Provider|Providers|Analytics|StructuredData|JsonLd|Script|Reporter|Tracker|Boundary)$/;
const IMPORT = /(?:import|export)\s+(type\s+)?(?:([\w$]+)\s*,\s*)?(?:\{([^}]+)\}|\*\s+as\s+[\w$]+|\*)?\s*(?:from\s*)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx"];

export function componentKey(source: string, exportName: string) {
  return `${source}#${exportName}`;
}

export function usedComponents(dir: string, model?: ArchitectureModel): UsedComponent[] {
  const files = walk(dir);
  const known = new Set(files);
  const aliases = readAliases(dir);
  const used = new Map<string, UsedComponent>();
  const add = (source: string, exportName: string, name?: string) => {
    const resolved = resolveExport(dir, source, exportName, known);
    if (!resolved) return;
    const normalised = resolved.exportName === "default" ? namedDefault(dir, resolved.file) ?? "default" : resolved.exportName;
    const label = name && name !== "default" ? name : normalised === "default" ? titleCase(path.basename(resolved.file).replace(/\.[^.]+$/, "")) : normalised;
    if (!/^[A-Z]/.test(label) && normalised !== "default") return;
    if (NON_VISUAL.test(label) || isRouteFile(resolved.file) || PREVIEW_FILE.test(resolved.file)) return;
    const key = componentKey(resolved.file, normalised);
    if (!used.has(key)) used.set(key, { name: label, exportName: normalised, source: resolved.file });
  };

  if (model) {
    for (const node of Object.values(model.nodes)) {
      if (node.type !== "component" || !node.definition) continue;
      add(node.definition.source.file, node.definition.exportName, node.name);
    }
  }

  const start = unique([
    ...(model
      ? Object.values(model.nodes).flatMap((node) => (node.type === "page" || node.type === "layout") && node.definition?.source.file && !PREVIEW_FILE.test(node.definition.source.file) ? [node.definition.source.file] : [])
      : []),
    ...files.filter((file) => isRouteFile(file) && !PREVIEW_FILE.test(file)),
  ]);
  const seen = new Set<string>();
  const queue = [...start];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file) || !known.has(file)) continue;
    seen.add(file);
    for (const imported of importsOf(dir, file, known, aliases)) {
      queue.push(imported.file);
      for (const followed of reexportsOf(dir, imported.file, known, aliases)) queue.push(followed);
      for (const exportName of imported.names) add(imported.file, exportName);
    }
  }
  return [...used.values()].sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
}

function isRouteFile(file: string) {
  return !PREVIEW_FILE.test(file) && (ROUTE_FILE.test(file) || /(^|\/)(page|layout)\.(tsx|jsx)$/.test(file));
}

function walk(root: string, dir = root, out: string[] = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIR.has(entry.name) || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(root, full, out);
    else if (entry.isFile() && SOURCE.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join("/"));
  }
  return out;
}

function importsOf(dir: string, file: string, known: Set<string>, aliases: Alias[]) {
  const text = read(dir, file);
  const out: { file: string; names: string[] }[] = [];
  for (const match of text.matchAll(IMPORT)) {
    if (match[1] || match[0].startsWith("export type")) continue;
    const spec = match[4] ?? match[5];
    if (!spec) continue;
    const resolved = resolveImport(file, spec, known, aliases);
    if (!resolved) continue;
    out.push({ file: resolved, names: importedNames(match[0], match[2], match[3], resolved, dir) });
  }
  return out;
}

function importedNames(statement: string, defaultName: string | undefined, named: string | undefined, file: string, dir: string) {
  const names = new Set<string>();
  if (defaultName) names.add("default");
  if (named) {
    for (const part of named.split(",")) {
      const trimmed = part.trim();
      if (!trimmed || trimmed.startsWith("type ")) continue;
      const local = trimmed.split(/\s+as\s+/)[0]?.trim();
      if (local) names.add(local);
    }
  }
  if (statement.includes("* as") || (!defaultName && !named && statement.includes("from"))) {
    for (const name of exportedNames(dir, file)) names.add(name);
  }
  if (!names.size && !statement.startsWith("import(") && !statement.startsWith("export")) {
    for (const name of exportedNames(dir, file)) names.add(name);
  }
  return [...names];
}

function reexportsOf(dir: string, file: string, known: Set<string>, aliases: Alias[]) {
  const text = read(dir, file);
  const out: string[] = [];
  for (const match of text.matchAll(/export\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s*['"]([^'"]+)['"]/g)) {
    const resolved = resolveImport(file, match[1]!, known, aliases);
    if (resolved) out.push(resolved);
  }
  return out;
}

function resolveExport(dir: string, file: string, exportName: string, known: Set<string>, seen = new Set<string>()): { file: string; exportName: string } | null {
  if (!known.has(file) || seen.has(`${file}#${exportName}`)) return { file, exportName };
  seen.add(`${file}#${exportName}`);
  const text = read(dir, file);
  if (exportName === "default") {
    const local = /export\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Z][A-Za-z0-9]*)/.exec(text)?.[1]
      ?? /export\s+default\s+([A-Z][A-Za-z0-9]*)/.exec(text)?.[1];
    if (local && exportedNames(dir, file).includes(local)) return { file, exportName: local };
    return { file, exportName: "default" };
  }
  const reexport = [...text.matchAll(/export\s+\{\s*([^}]+)\s*\}\s*from\s*['"]([^'"]+)['"]/g)];
  for (const match of reexport) {
    for (const part of match[1]!.split(",")) {
      const [from, to] = part.trim().split(/\s+as\s+/).map((item) => item.trim());
      const exported = to || from;
      if (exported !== exportName || !from) continue;
      const resolved = resolveImport(file, match[2]!, known, readAliases(dir));
      if (resolved) return resolveExport(dir, resolved, from === "default" ? "default" : from, known, seen);
    }
  }
  const star = [...text.matchAll(/export\s+\*\s+from\s*['"]([^'"]+)['"]/g)];
  if (!exportedNames(dir, file).includes(exportName)) {
    for (const match of star) {
      const resolved = resolveImport(file, match[1]!, known, readAliases(dir));
      if (resolved && (exportedNames(dir, resolved).includes(exportName) || exportName === "default")) {
        return resolveExport(dir, resolved, exportName, known, seen);
      }
    }
  }
  return { file, exportName };
}

function namedDefault(dir: string, file: string) {
  const text = read(dir, file);
  return /export\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Z][A-Za-z0-9]*)/.exec(text)?.[1]
    ?? /export\s+default\s+([A-Z][A-Za-z0-9]*)/.exec(text)?.[1]
    ?? exportedNames(dir, file).find((name) => name !== "default");
}

function exportedNames(dir: string, file: string) {
  const text = read(dir, file);
  const names = new Set<string>();
  for (const match of text.matchAll(/export\s+(?:async\s+)?function\s+([A-Z][A-Za-z0-9]*)/g)) names.add(match[1]!);
  for (const match of text.matchAll(/export\s+(?:const|let|class)\s+([A-Z][A-Za-z0-9]*)/g)) names.add(match[1]!);
  for (const match of text.matchAll(/export\s+\{\s*([^}]+)\s*\}/g)) {
    for (const part of match[1]!.split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && (/^[A-Z]/.test(name) || name === "default")) names.add(name);
    }
  }
  if (/export\s+default\s+/.test(text)) names.add("default");
  return [...names];
}

interface Alias {
  prefix: string;
  targets: string[];
}

function readAliases(dir: string): Alias[] {
  const aliases: Alias[] = [{ prefix: "@/", targets: [""] }, { prefix: "~/", targets: [""] }];
  for (const name of ["tsconfig.json", "jsconfig.json"]) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")) as { compilerOptions?: { paths?: Record<string, string[]> } };
      for (const [pattern, targets] of Object.entries(parsed.compilerOptions?.paths ?? {})) {
        if (!pattern.endsWith("/*")) continue;
        aliases.unshift({ prefix: pattern.slice(0, -1), targets: targets.map((target) => target.replace(/^\.\//, "").replace(/\*$/, "")) });
      }
    } catch {
      continue;
    }
  }
  return aliases;
}

function resolveImport(fromFile: string, spec: string, files: Set<string>, aliases: Alias[]) {
  if (spec.startsWith(".")) {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
    return candidates(base).find((file) => files.has(file)) ?? null;
  }
  for (const alias of aliases) {
    if (!spec.startsWith(alias.prefix)) continue;
    const rest = spec.slice(alias.prefix.length);
    for (const target of alias.targets) {
      const found = candidates(path.posix.normalize(path.posix.join(target, rest))).find((file) => files.has(file));
      if (found) return found;
    }
  }
  return null;
}

function candidates(base: string) {
  const clean = base.replace(/\.(?:[cm]?[jt]sx?)$/, "");
  return [...EXTENSIONS.map((ext) => `${clean}${ext}`), ...EXTENSIONS.filter(Boolean).map((ext) => `${clean}/index${ext}`)];
}

function read(dir: string, file: string) {
  try {
    return fs.readFileSync(path.join(dir, file), "utf8");
  } catch {
    return "";
  }
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function titleCase(value: string) {
  return value.split(/[-_]/).map((part) => part.slice(0, 1).toUpperCase() + part.slice(1)).join("");
}
