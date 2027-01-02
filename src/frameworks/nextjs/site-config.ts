import fs from "node:fs";
import path from "node:path";

export const SITE_SCOPE_MARK = "designspan-site-scope";
const CONFIG_FILES = ["next.config.js", "next.config.mjs", "next.config.ts", "next.config.mts"];

function originalJsName() {
  return "next.config.designspan-original.js";
}

function wrapperSource(originalImport: string | null, originalRequire: string | null) {
  const load = originalRequire
    ? `const loaded = require(${JSON.stringify(originalRequire)});
  const value = loaded && loaded.__esModule ? loaded.default : loaded;`
    : originalImport
      ? `const loaded = await import(${JSON.stringify(originalImport)});
  const value = loaded.default ?? loaded;`
      : `const value = {};`;
  return `// ${SITE_SCOPE_MARK}
const path = require("node:path");

function addSiteLoader(rules) {
  const next = { ...(rules ?? {}) };
  for (const glob of ["*.tsx", "*.jsx"]) {
    const prev = next[glob];
    const prevLoaders = !prev ? [] : Array.isArray(prev) ? prev : prev.loaders ?? [prev];
    const base = prev && !Array.isArray(prev) && typeof prev === "object" ? prev : {};
    next[glob] = { ...base, condition: base.condition ?? { not: "foreign" }, loaders: [...prevLoaders, path.join(process.cwd(), ".cockpit/site-mark-loader.cjs")] };
  }
  return next;
}

module.exports = async (phase, ctx) => {
  ${load}
  const base = typeof value === "function" ? await value(phase, ctx) : (value ?? {});
  return { ...base, turbopack: { ...(base.turbopack ?? {}), rules: addSiteLoader(base.turbopack?.rules) } };
};
`;
}

export function prepareSiteConfig(workspace: string) {
  const loader = path.join(workspace, ".cockpit/site-mark-loader.cjs");
  if (!fs.existsSync(loader)) return;
  const js = path.join(workspace, "next.config.js");
  if (fs.existsSync(js) && fs.readFileSync(js, "utf8").includes(SITE_SCOPE_MARK)) return;
  if (fs.existsSync(js)) {
    const original = path.join(workspace, originalJsName());
    fs.renameSync(js, original);
    fs.writeFileSync(js, wrapperSource(null, `./${originalJsName()}`));
    return;
  }
  const existing = CONFIG_FILES.map((name) => path.join(workspace, name)).find((file) => fs.existsSync(file));
  fs.writeFileSync(js, wrapperSource(existing ? `./${path.basename(existing)}` : null, null));
}
