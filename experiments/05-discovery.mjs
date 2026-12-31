import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fixture } from "./lib.mjs";
const ts = createRequire(path.join(fixture, "package.json"))("typescript");

const proj = path.resolve(process.argv[2] ?? fixture);
const cfgPath = path.join(proj, "tsconfig.json");
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(cfgPath, ts.sys.readFile).config, ts.sys, proj);
const program = ts.createProgram(cfg.fileNames, { ...cfg.options, noEmit: true });
const checker = program.getTypeChecker();

const appDir = ["app", "src/app"].map((d) => path.join(proj, d)).find(fs.existsSync);
const rel = (f) => path.relative(proj, f);
const isLocal = (f) => f.startsWith(proj) && !f.includes("/node_modules/");
const isPrimitive = (f) => /\/components\/ui\//.test(f);

function componentDecl(sym) {
  if (sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
  const d = sym.valueDeclaration ?? sym.declarations?.[0];
  if (!d) return null;
  const f = d.getSourceFile().fileName;
  if (!isLocal(f) || !/\.(tsx|jsx)$/.test(f)) return null;
  // follow next/dynamic and React.lazy wrappers to the imported component
  if (ts.isVariableDeclaration(d) && d.initializer && ts.isCallExpression(d.initializer)) {
    const m = d.initializer.getText().match(/import\(\s*['"]([^'"]+)['"]\s*\)/);
    if (m) {
      const res = ts.resolveModuleName(m[1], f, cfg.options, ts.sys).resolvedModule;
      const sf = res && program.getSourceFile(res.resolvedFileName);
      const mod = sf && checker.getSymbolAtLocation(sf);
      if (mod) {
        const exps = checker.getExportsOfModule(mod);
        const named = d.initializer.getText().match(/\.\s*([A-Z]\w*)\s*\}/);
        const target = exps.find((e) => e.name === (named?.[1] ?? "default")) ?? exps.find((e) => e.name === sym.name);
        if (target) return componentDecl(target);
      }
    }
  }
  return { name: sym.name === "default" ? path.basename(f) : sym.name, file: f, decl: d };
}

function children(decl) {
  const out = new Map();
  const visit = (n) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName;
      const text = tag.getText();
      if (/^[A-Z]/.test(text)) {
        const sym = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(tag) ? tag.name : tag);
        const c = sym && componentDecl(sym);
        if (c && c.decl !== decl) out.set(c.file + "#" + c.name, c);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(decl);
  return [...out.values()];
}

function defaultExport(file) {
  const sf = program.getSourceFile(file);
  const mod = checker.getSymbolAtLocation(sf);
  const exp = mod && checker.getExportsOfModule(mod).find((s) => s.name === "default");
  return exp && componentDecl(exp);
}

let count = 0;
function tree(c, depth, seen) {
  count++;
  const kids = [];
  for (const k of children(c.decl)) {
    const key = k.file + "#" + k.name;
    if (seen.has(key)) continue;
    if (isPrimitive(k.file)) continue;
    kids.push(tree(k, depth + 1, new Set([...seen, key])));
  }
  return { name: c.name, file: rel(c.file), kids };
}

function walk(d, acc = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/^(page|layout)\.(tsx|jsx)$/.test(e.name)) acc.push(p);
  }
  return acc;
}

const t0 = Date.now();
const files = walk(appDir);
const result = files.map((f) => {
  const c = defaultExport(f);
  const route = "/" + path.relative(appDir, path.dirname(f));
  return { route, kind: path.basename(f).split(".")[0], tree: c ? tree(c, 0, new Set()) : null };
});
const print = (n, d) => { console.log("  ".repeat(d) + n.name + "  (" + n.file + ")"); n.kids.forEach((k) => print(k, d + 1)); };
const limit = Number(process.argv[3] ?? 100);
for (const r of result.slice(0, limit)) {
  console.log(`${r.kind} ${r.route}`);
  if (r.tree) print(r.tree, 1); else console.log("  <unresolved>");
}
console.log({ entries: result.length, unresolved: result.filter((r) => !r.tree).length, nodes: count, ms: Date.now() - t0 });
