import path from "node:path";
import ts from "typescript";
import type { FrameworkAdapter } from "../../frameworks/types";
import { isLocalFile, posixPath } from "../platform";
import type { ArchitectureMetadata, ArchitectureModel, ArchitectureNode, ComponentDefinition } from "./types";

interface Component {
  name: string;
  file: string;
  decl: ts.Declaration;
  definition: ComponentDefinition;
}

interface ChildRef {
  name: string;
  component: Component | null;
  uncertain?: string;
}

const NON_VISUAL = /(Provider|Providers|Analytics|StructuredData|JsonLd|Script|Reporter|Tracker|Boundary)$/;
const PRIMITIVE_DIR = /(^|\/)components\/ui\//;

export function discoverArchitecture(projectDir: string, adapter: FrameworkAdapter, metadata: ArchitectureMetadata = {}): ArchitectureModel {
  const root = path.resolve(projectDir);
  const configPath = path.join(root, "tsconfig.json");
  const config = ts.parseJsonConfigFileContent(ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, root);
  const program = ts.createProgram(config.fileNames, { ...config.options, noEmit: true });
  const checker = program.getTypeChecker();
  const rel = (file: string) => path.relative(root, file).split(path.sep).join("/");
  const isLocal = (file: string) => isLocalFile(root, file) && !posixPath(file).includes("/node_modules/") && !rel(file).startsWith(".cockpit/");
  const sourceFile = (file: string) => program.getSourceFile(file) ?? program.getSourceFile(posixPath(file));

  const resolve = (symbol: ts.Symbol | undefined, depth = 0): Component | null => {
    if (!symbol || depth > 4) return null;
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    let decl = (target.valueDeclaration ?? target.declarations?.[0]) as ts.Declaration | undefined;
    if (!decl) return null;
    if (ts.isExportAssignment(decl) && ts.isIdentifier(decl.expression)) return resolve(checker.getSymbolAtLocation(decl.expression), depth + 1);
    const sf = decl.getSourceFile();
    if (!isLocal(sf.fileName) || !/\.(tsx|jsx)$/.test(sf.fileName)) return null;

    if (ts.isVariableDeclaration(decl) && decl.initializer) {
      if (ts.isIdentifier(decl.initializer)) return resolve(checker.getSymbolAtLocation(decl.initializer), depth + 1);
      if (ts.isCallExpression(decl.initializer)) {
        const text = decl.initializer.getText();
        const lazy = /import\(\s*['"]([^'"]+)['"]\s*\)/.exec(text);
        if (lazy?.[1]) {
          const resolved = ts.resolveModuleName(lazy[1], sf.fileName, config.options, ts.sys).resolvedModule;
          const modFile = resolved && sourceFile(resolved.resolvedFileName);
          const mod = modFile && checker.getSymbolAtLocation(modFile);
          if (mod) {
            const exports = checker.getExportsOfModule(mod);
            const named = /\.\s*([A-Z]\w*)\s*\}/.exec(text)?.[1];
            const found = exports.find((e) => e.name === (named ?? "default")) ?? exports.find((e) => e.name === target.name);
            if (found) return resolve(found, depth + 1);
          }
        }
      }
      const init = decl.initializer;
      if (!ts.isArrowFunction(init) && !ts.isFunctionExpression(init) && !(ts.isCallExpression(init) && /lazy|dynamic/.test(init.expression.getText()))) return null;
    }

    const declared = (decl as ts.NamedDeclaration).name;
    const name = declared && ts.isIdentifier(declared) ? declared.text : path.basename(sf.fileName).replace(/\.\w+$/, "");
    const file = rel(sf.fileName);
    const line = sf.getLineAndCharacterOfPosition(decl.getStart()).line + 1;
    return { name, file, decl, definition: { id: `${file}#${name}`, exportName: target.name, source: { file, line }, needsProps: needsProps(decl) } };
  };

  const needsProps = (decl: ts.Declaration) => {
    const fn = ts.isFunctionDeclaration(decl) ? decl : ts.isVariableDeclaration(decl) && decl.initializer && (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)) ? decl.initializer : null;
    const param = fn?.parameters[0];
    if (!param) return false;
    const type = checker.getTypeAtLocation(param);
    return type.getProperties().some((p) => !(p.flags & ts.SymbolFlags.Optional));
  };

  const isExported = (c: Component) => {
    const mod = checker.getSymbolAtLocation(c.decl.getSourceFile());
    if (!mod) return false;
    return checker.getExportsOfModule(mod).some((e) => {
      const s = e.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(e) : e;
      const d = s.valueDeclaration ?? s.declarations?.[0];
      return d === c.decl || (d && ts.isExportAssignment(d) && d.expression.getText() === c.name);
    });
  };

  const childCache = new Map<ts.Declaration, ChildRef[]>();
  const childrenOf = (c: Component): ChildRef[] => {
    const cached = childCache.get(c.decl);
    if (cached) return cached;
    const found = new Map<string, ChildRef>();
    const visit = (node: ts.Node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName;
        const text = tag.getText();
        if (/^[A-Z]/.test(text)) {
          const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(tag) ? tag.name : tag);
          const child = resolve(symbol);
          if (child && child.decl !== c.decl) found.set(child.definition.id, { name: child.name, component: child });
          else if (!child) {
            const decl = symbol && (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
            const file = (decl?.valueDeclaration ?? decl?.declarations?.[0])?.getSourceFile().fileName;
            if (!file || isLocal(file)) {
              const name = ts.isPropertyAccessExpression(tag) ? tag.name.getText() : text;
              found.set(`uncertain:${name}`, { name, component: null, uncertain: `Discovery could not confirm that ${name} is a component used here.` });
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(c.decl);
    const list = [...found.values()];
    childCache.set(c.decl, list);
    return list;
  };

  const hide = new Set(metadata.hide ?? []);
  const include = new Set(metadata.include ?? []);
  const matches = (set: Set<string>, c: Component) => set.has(c.definition.id) || set.has(c.name) || set.has(c.file);

  const visibleChildren = (c: Component, seen: Set<string>): ChildRef[] => {
    const out: ChildRef[] = [];
    for (const child of childrenOf(c)) {
      if (!child.component) {
        if (!hide.has(child.name)) out.push(child);
        continue;
      }
      if (seen.has(child.component.definition.id)) continue;
      if (matches(hide, child.component)) continue;
      const forced = matches(include, child.component);
      if (!forced && PRIMITIVE_DIR.test(child.component.file)) continue;
      if (!forced && (NON_VISUAL.test(child.component.name) || !isExported(child.component))) {
        out.push(...visibleChildren(child.component, new Set([...seen, child.component.definition.id])));
        continue;
      }
      out.push(child);
    }
    return [...new Map(out.map((x) => [x.component?.definition.id ?? `uncertain:${x.name}`, x])).values()];
  };

  const nodes: Record<string, ArchitectureNode> = {};
  const warnings: string[] = [];
  const add = (node: Omit<ArchitectureNode, "children">) => {
    const full = { ...node, name: metadata.rename?.[node.id] ?? node.name, children: [] };
    nodes[node.id] = full;
    if (node.parentId) nodes[node.parentId]!.children.push(node.id);
    return full;
  };

  const rootId = "app";
  add({ id: rootId, type: "application", name: path.basename(root), parentId: null });

  const expand = (parentId: string, c: Component, seen: Set<string>) => {
    for (const child of visibleChildren(c, seen)) {
      const id = `${parentId}/${child.name}`;
      if (nodes[id] || hide.has(id)) continue;
      if (!child.component) {
        add({ id, type: "component", name: child.name, parentId, uncertain: child.uncertain });
        continue;
      }
      add({ id, type: "component", name: child.component.name, parentId, definition: child.component.definition });
      expand(id, child.component, new Set([...seen, child.component.definition.id]));
    }
  };

  for (const entry of adapter.routes(root)) {
    const sf = sourceFile(entry.file);
    const mod = sf && checker.getSymbolAtLocation(sf);
    const exported = mod && checker.getExportsOfModule(mod).find((e) => e.name === "default");
    const c = resolve(exported);
    const id = `${entry.kind}:${entry.route}`;
    if (nodes[id]) continue;
    const name = entry.kind === "layout" ? (entry.route === "/" ? "Root layout" : `${entry.route} layout`) : entry.route;
    if (!c) {
      warnings.push(`Could not read ${rel(entry.file)}.`);
      add({ id, type: entry.kind, name, parentId: rootId, route: entry.route, uncertain: `Discovery could not read ${rel(entry.file)}.` });
      continue;
    }
    add({ id, type: entry.kind, name, parentId: rootId, definition: c.definition, route: entry.route });
    expand(id, c, new Set([c.definition.id]));
  }

  for (const [id, parentId] of Object.entries(metadata.reparent ?? {})) {
    const node = nodes[id];
    const parent = nodes[parentId];
    if (!node || !parent) {
      warnings.push(`Metadata refers to a missing node: ${!node ? id : parentId}.`);
      continue;
    }
    if (node.parentId) nodes[node.parentId]!.children = nodes[node.parentId]!.children.filter((child) => child !== id);
    node.parentId = parentId;
    if (!parent.children.includes(id)) parent.children.push(id);
    node.uncertain = undefined;
  }

  const confirmed = new Set(metadata.confirm ?? []);
  for (const node of Object.values(nodes)) {
    if (node.uncertain && confirmed.has(node.id)) node.uncertain = undefined;
  }

  for (const key of new Set([...Object.keys(metadata.rename ?? {}), ...(metadata.confirm ?? []), ...Object.keys(metadata.reparent ?? {}), ...Object.values(metadata.reparent ?? {})])) {
    if (!nodes[key]) warnings.push(`Metadata refers to a missing node: ${key}.`);
  }
  return { rootId, nodes, warnings };
}
