import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import type { ArchitectureModel } from "../architecture/types";
import { cockpitDir } from "../config";
import { siteMarks } from "./marks";

export const SITE_SCOPE_FILES = ["site-scope.tsx", "site-marks.json", "site-transform.cjs", "site-mark-loader.cjs"] as const;

const SCOPE_COMPONENT = `import type { ReactNode } from "react";

export function CockpitScope({ id, children }: { id: string; children: ReactNode }) {
  return <span data-cockpit-node={id} style={{ display: "contents" }}>{children}</span>;
}
`;

function writeIfChanged(file: string, content: string) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function packageRoot(from: string) {
  let dir = from;
  for (;;) {
    const pkg = path.join(dir, "package.json");
    if (fs.existsSync(pkg)) {
      try {
        if (JSON.parse(fs.readFileSync(pkg, "utf8")).name === "designspan") return dir;
      } catch {
        /* keep walking */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) return from;
    dir = parent;
  }
}

function transformModule(root: string) {
  const src = path.join(root, "src/core/site-scope/transform.ts");
  if (fs.existsSync(src)) {
    const compiled = ts.transpileModule(fs.readFileSync(src, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      fileName: "transform.ts",
    }).outputText;
    const typescript = createRequire(path.join(root, "package.json")).resolve("typescript");
    return compiled.replace(/require\(["']typescript["']\)/g, `require(${JSON.stringify(typescript)})`).replace(/require\(["']\.\/marks["']\)/g, "({})");
  }
  const dist = path.join(root, "dist/site-transform.cjs");
  if (fs.existsSync(dist)) return fs.readFileSync(dist, "utf8");
  throw new Error("The Site scope transform is missing.");
}

function loaderSource() {
  return `const fs = require("node:fs");
const path = require("node:path");
const { transformSiteSource } = require("./site-transform.cjs");

module.exports = function siteMarkLoader(source) {
  try {
    const file = this.resourcePath || "";
    if (!file || file.includes(path.sep + "node_modules" + path.sep) || file.includes(path.sep + ".cockpit" + path.sep) || file.includes(path.sep + "cockpit-preview" + path.sep) || file.includes(path.sep + ".next" + path.sep)) return source;
    const marks = JSON.parse(fs.readFileSync(path.join(__dirname, "site-marks.json"), "utf8"));
    const workspace = path.dirname(__dirname);
    const rel = path.relative(workspace, file).split(path.sep).join("/");
    return transformSiteSource(source, rel, marks);
  } catch {
    return source;
  }
};
`;
}

export function installSiteScope(workspace: string, model: ArchitectureModel) {
  const dir = cockpitDir(workspace);
  const marks = siteMarks(workspace, model);
  const root = packageRoot(import.meta.dirname);
  writeIfChanged(path.join(dir, "site-scope.tsx"), SCOPE_COMPONENT);
  writeIfChanged(path.join(dir, "site-marks.json"), JSON.stringify(marks, null, 2) + "\n");
  writeIfChanged(path.join(dir, "site-transform.cjs"), transformModule(root));
  writeIfChanged(path.join(dir, "site-mark-loader.cjs"), loaderSource());
  return createHash("sha1").update(JSON.stringify(marks)).digest("hex");
}
