import fs from "node:fs";
import path from "node:path";

const SKIP = new Set(["node_modules", ".git", ".next", "dist", "coverage", ".scratch"]);
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"];

function walk(root: string, dir = root, out: string[] = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || (entry.name.startsWith(".") && entry.name !== ".cockpit")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(root, full, out);
    else if (entry.isFile() && SOURCE.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join("/"));
  }
  return out;
}

function resolveImport(fromFile: string, spec: string, files: Set<string>) {
  if (spec.startsWith(".")) {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
    return candidates(base).find((file) => files.has(file)) ?? null;
  }
  if (spec.startsWith("@/")) return candidates(spec.slice(2)).find((file) => files.has(file)) ?? null;
  return candidates(spec).find((file) => files.has(file)) ?? null;
}

function candidates(base: string) {
  const clean = base.replace(/\.(?:[cm]?[jt]sx?)$/, "");
  return [...EXTENSIONS.map((ext) => `${clean}${ext}`), ...EXTENSIONS.filter(Boolean).map((ext) => `${clean}/index${ext}`)];
}

export function importerFiles(workspace: string, changed: string[]) {
  const files = walk(workspace);
  const known = new Set(files);
  const reverse = new Map<string, string[]>();
  for (const file of files) {
    let text = "";
    try {
      text = fs.readFileSync(path.join(workspace, file), "utf8");
    } catch {
      continue;
    }
    for (const match of text.matchAll(IMPORT)) {
      const target = resolveImport(file, match[1]!, known);
      if (!target) continue;
      const list = reverse.get(target) ?? [];
      list.push(file);
      reverse.set(target, list);
    }
  }
  const found = new Set<string>();
  const queue = [...changed];
  while (queue.length) {
    const file = queue.pop()!;
    for (const importer of reverse.get(file) ?? []) {
      if (found.has(importer)) continue;
      found.add(importer);
      queue.push(importer);
    }
  }
  return [...found];
}
