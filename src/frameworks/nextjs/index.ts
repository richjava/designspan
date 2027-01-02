import fs from "node:fs";
import path from "node:path";
import type { FrameworkAdapter, PreviewTarget, RouteEntry } from "../types";
import { firstDir, HIDE_CHROME, importPath, nextPackage, PREVIEW_DIR, startNextDev, writeIfChanged } from "./shared";
import { prepareSiteConfig } from "./site-config";

function appDir(projectDir: string) {
  return firstDir(projectDir, ["app", "src/app"]);
}

function routeOf(root: string, dir: string) {
  const parts = path
    .relative(root, dir)
    .split(path.sep)
    .filter((p) => p && !/^\(.*\)$/.test(p) && !p.startsWith("@"));
  return "/" + parts.join("/");
}

function walk(root: string, dir: string, out: RouteEntry[]) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith("_") && entry.name !== "node_modules" && entry.name !== PREVIEW_DIR) walk(root, full, out);
      continue;
    }
    const match = /^(page|layout)\.(tsx|jsx)$/.exec(entry.name);
    if (match) out.push({ kind: match[1] as RouteEntry["kind"], route: routeOf(root, dir), file: full });
  }
  return out;
}

function mountPreviews(workspace: string, targets: PreviewTarget[], revision: string) {
  const root = path.join(appDir(workspace)!, PREVIEW_DIR);
  writeIfChanged(path.join(root, "revision/route.ts"), `export function GET() { return new Response(${JSON.stringify(revision)}); }\n`);
  writeIfChanged(path.join(root, "chrome.tsx"), `"use client";\n${HIDE_CHROME}`);
  const keep = new Set(["revision", "chrome.tsx"]);
  for (const t of targets) {
    keep.add(t.key);
    const dir = path.join(root, t.key);
    const source = t.harness ?? t.definition.source.file;
    const name = t.harness ? "default" : t.definition.exportName;
    const spec = JSON.stringify(importPath(dir, workspace, source));
    const imp = name === "default" ? `import Target from ${spec};` : `import { ${name} as Target } from ${spec};`;
    writeIfChanged(
      path.join(dir, "page.tsx"),
      `// @ts-nocheck\n${imp}\nimport { HideChrome } from "../chrome";\nexport default function CockpitPreview() {\n  return <><HideChrome /><div data-cockpit-preview=${JSON.stringify(t.key)} data-cockpit-revision=${JSON.stringify(revision)} style={{ width: "100%", display: "flow-root" }}><Target /></div></>;\n}\n`,
    );
  }
  for (const entry of fs.readdirSync(root)) if (!keep.has(entry)) fs.rmSync(path.join(root, entry), { recursive: true, force: true });
}

export const nextjs: FrameworkAdapter = {
  id: "nextjs",
  detect(projectDir) {
    const pkg = nextPackage(projectDir);
    if ("error" in pkg) return { supported: false, reason: pkg.error };
    if (!appDir(projectDir)) return { supported: false, reason: "No App Router app/ or src/app/ folder was found." };
    return { supported: true, version: pkg.version };
  },
  routes(projectDir) {
    const root = appDir(projectDir);
    if (!root) return [];
    return walk(root, root, []).sort((a, b) => a.route.localeCompare(b.route) || a.kind.localeCompare(b.kind));
  },
  prepareDev: prepareSiteConfig,
  startDev: (workspace) => {
    prepareSiteConfig(workspace);
    return startNextDev(workspace, `/${PREVIEW_DIR}/revision`);
  },
  mountPreviews,
  previewPath: (key) => `/${PREVIEW_DIR}/${key}`,
  generatedFiles: [`**/${PREVIEW_DIR}/**`, ".next/**", "next-env.d.ts", ".cockpit/site-*", "next.config.designspan-original.js"],
  captureStyles: "nextjs-portal{display:none!important}",
};
