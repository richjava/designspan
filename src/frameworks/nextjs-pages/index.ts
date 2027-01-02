import fs from "node:fs";
import path from "node:path";
import type { FrameworkAdapter, PreviewTarget, RouteEntry } from "../types";
import { firstDir, HIDE_CHROME, importPath, nextPackage, PREVIEW_DIR, startNextDev, writeIfChanged } from "../nextjs/shared";
import { prepareSiteConfig } from "../nextjs/site-config";

function pagesDir(projectDir: string) {
  return firstDir(projectDir, ["pages", "src/pages"]);
}

function appDir(projectDir: string) {
  return firstDir(projectDir, ["app", "src/app"]);
}

function routeOf(root: string, file: string) {
  const relative = path.relative(root, file).split(path.sep).join("/").replace(/\.(tsx|jsx)$/, "");
  const parts = relative.split("/").filter((part) => part && part !== "index");
  return "/" + parts.join("/");
}

function walk(root: string, dir: string, out: RouteEntry[]) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "api" && entry.name !== "node_modules" && entry.name !== PREVIEW_DIR) walk(root, full, out);
      continue;
    }
    if (entry.name === "_app.tsx" || entry.name === "_app.jsx") {
      out.push({ kind: "layout", route: "/", file: full });
      continue;
    }
    if (entry.name.startsWith("_") || !/\.(tsx|jsx)$/.test(entry.name)) continue;
    out.push({ kind: "page", route: routeOf(root, full), file: full });
  }
  return out;
}

function mountPreviews(workspace: string, targets: PreviewTarget[], revision: string) {
  const pages = pagesDir(workspace)!;
  const root = path.join(pages, PREVIEW_DIR);
  const api = path.join(pages, "api", PREVIEW_DIR);
  writeIfChanged(path.join(api, "revision.ts"), `import type { NextApiRequest, NextApiResponse } from "next";\nexport default function handler(_req: NextApiRequest, res: NextApiResponse) { res.status(200).send(${JSON.stringify(revision)}); }\n`);
  writeIfChanged(path.join(root, "chrome.tsx"), HIDE_CHROME);
  const keep = new Set(["chrome.tsx"]);
  for (const t of targets) {
    keep.add(`${t.key}.tsx`);
    const source = t.harness ?? t.definition.source.file;
    const name = t.harness ? "default" : t.definition.exportName;
    const spec = JSON.stringify(importPath(root, workspace, source));
    const imp = name === "default" ? `import Target from ${spec};` : `import { ${name} as Target } from ${spec};`;
    writeIfChanged(
      path.join(root, `${t.key}.tsx`),
      `// @ts-nocheck\n${imp}\nimport { HideChrome } from "./chrome";\nexport default function CockpitPreview() {\n  return <><HideChrome /><div data-cockpit-preview=${JSON.stringify(t.key)} data-cockpit-revision=${JSON.stringify(revision)} style={{ width: "100%", display: "flow-root" }}><Target /></div></>;\n}\n`,
    );
  }
  if (fs.existsSync(root)) {
    for (const entry of fs.readdirSync(root)) if (!keep.has(entry)) fs.rmSync(path.join(root, entry), { recursive: true, force: true });
  }
}

export const nextjsPages: FrameworkAdapter = {
  id: "nextjs-pages",
  detect(projectDir) {
    const pkg = nextPackage(projectDir);
    if ("error" in pkg) return { supported: false, reason: pkg.error };
    if (appDir(projectDir)) return { supported: false, reason: "This project uses the App Router." };
    if (!pagesDir(projectDir)) return { supported: false, reason: "No Pages Router pages/ or src/pages/ folder was found." };
    return { supported: true, version: pkg.version };
  },
  routes(projectDir) {
    const root = pagesDir(projectDir);
    if (!root) return [];
    return walk(root, root, []).sort((a, b) => a.route.localeCompare(b.route) || a.kind.localeCompare(b.kind));
  },
  prepareDev: prepareSiteConfig,
  startDev: (workspace) => {
    prepareSiteConfig(workspace);
    return startNextDev(workspace, `/api/${PREVIEW_DIR}/revision`);
  },
  mountPreviews,
  previewPath: (key) => key === "revision" ? `/api/${PREVIEW_DIR}/revision` : `/${PREVIEW_DIR}/${key}`,
  generatedFiles: [`**/${PREVIEW_DIR}/**`, `**/api/${PREVIEW_DIR}/**`, ".next/**", "next-env.d.ts", ".cockpit/site-*", "next.config.designspan-original.js"],
  captureStyles: "nextjs-portal{display:none!important}",
};
