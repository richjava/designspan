import path from "node:path";
import ts from "typescript";
import type { FrameworkAdapter } from "../../frameworks/types";
import { isLocalFile, posixPath } from "../platform";
import { componentFunction, isForwardRefOrMemo, isLazyOrDynamic } from "./component-decl";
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
const REACT_TYPES = /\/node_modules\/(@types\/)?react(-dom)?\//;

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

    if (ts.isExportAssignment(decl) && ts.isCallExpression(decl.expression) && isLazyOrDynamic(decl.expression)) {
      const followed = followLazy(decl.expression, sf, target.name, depth);
      if (followed) return followed;
    }

    if (ts.isVariableDeclaration(decl) && decl.initializer) {
      if (ts.isIdentifier(decl.initializer)) return resolve(checker.getSymbolAtLocation(decl.initializer), depth + 1);
      if (ts.isCallExpression(decl.initializer)) {
        const followed = followLazy(decl.initializer, sf, target.name, depth);
        if (followed) return followed;
      }
      const init = decl.initializer;
      const componentInit = ts.isArrowFunction(init) || ts.isFunctionExpression(init)
        || (ts.isCallExpression(init) && (isLazyOrDynamic(init) || isForwardRefOrMemo(init)));
      if (!componentInit) return null;
    }

    const declared = (decl as ts.NamedDeclaration).name;
    const name = declared && ts.isIdentifier(declared) ? declared.text : path.basename(sf.fileName).replace(/\.\w+$/, "");
    const file = rel(sf.fileName);
    const line = sf.getLineAndCharacterOfPosition(decl.getStart()).line + 1;
    return { name, file, decl, definition: { id: `${file}#${name}`, exportName: target.name, source: { file, line }, needsProps: needsProps(decl) } };
  };

  const followLazy = (expr: ts.CallExpression, sf: ts.SourceFile, exportName: string, depth: number): Component | null => {
    const text = expr.getText();
    const lazy = /import\(\s*['"]([^'"]+)['"]\s*\)/.exec(text);
    if (!lazy?.[1]) return null;
    const resolved = ts.resolveModuleName(lazy[1], sf.fileName, config.options, ts.sys).resolvedModule;
    const modFile = resolved && sourceFile(resolved.resolvedFileName);
    const mod = modFile && checker.getSymbolAtLocation(modFile);
    if (!mod) return null;
    const exports = checker.getExportsOfModule(mod);
    const named = /\.\s*([A-Z]\w*)\s*\}/.exec(text)?.[1];
    const found = exports.find((e) => e.name === (named ?? "default")) ?? exports.find((e) => e.name === exportName);
    return found ? resolve(found, depth + 1) : null;
  };

  const needsProps = (decl: ts.Declaration) => {
    const fn = componentFunction(decl);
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

  const declarationFiles = (type: ts.Type) => {
    const files = new Set<string>();
    const add = (symbol?: ts.Symbol) => {
      if (!symbol) return;
      const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      for (const decl of target.declarations ?? []) files.add(decl.getSourceFile().fileName);
      if (target.valueDeclaration) files.add(target.valueDeclaration.getSourceFile().fileName);
    };
    add(type.aliasSymbol);
    add(type.getSymbol());
    for (const signature of type.getCallSignatures()) {
      if (signature.declaration) files.add(signature.declaration.getSourceFile().fileName);
    }
    return [...files];
  };

  const resolveFromType = (type: ts.Type, depth = 0): Component | null => {
    if (depth > 4) return null;
    if (type.isUnion()) {
      const parts = type.types.filter((part) => !(part.flags & ts.TypeFlags.Undefined) && !(part.flags & ts.TypeFlags.Null));
      const resolved = parts.map((part) => resolveFromType(part, depth + 1)).filter((part): part is Component => !!part);
      return new Set(resolved.map((part) => part.definition.id)).size === 1 ? resolved[0]! : null;
    }
    const fromSymbol = resolve(type.aliasSymbol, depth) ?? resolve(type.getSymbol(), depth);
    if (fromSymbol) return fromSymbol;
    for (const signature of type.getCallSignatures()) {
      let node: ts.Node | undefined = signature.declaration;
      while (node && !ts.isSourceFile(node)) {
        if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node) || ts.isExportAssignment(node)) && isLocal(node.getSourceFile().fileName)) {
          if (ts.isFunctionDeclaration(node) && node.name) {
            const found = resolve(checker.getSymbolAtLocation(node.name), depth + 1);
            if (found) return found;
          }
          if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
            const found = resolve(checker.getSymbolAtLocation(node.name), depth + 1);
            if (found) return found;
          }
        }
        node = node.parent;
      }
    }
    return null;
  };

  const isLibraryFile = (file: string) => posixPath(file).includes("/node_modules/") && !REACT_TYPES.test(posixPath(file)) && !posixPath(file).includes("/typescript/lib/");

  const typeArguments = (type: ts.Type): readonly ts.Type[] => {
    const aliasArgs = (type as ts.TypeReference).aliasTypeArguments;
    if (aliasArgs?.length) return aliasArgs;
    const objectFlags = (type as ts.ObjectType).objectFlags ?? 0;
    if (!(objectFlags & ts.ObjectFlags.Reference)) return [];
    return checker.getTypeArguments(type as ts.TypeReference);
  };

  const isLibraryComponent = (type: ts.Type): boolean => {
    if (type.isUnion()) {
      const parts = type.types.filter((part) => !(part.flags & ts.TypeFlags.Undefined) && !(part.flags & ts.TypeFlags.Null));
      return parts.length > 0 && parts.every(isLibraryComponent);
    }
    if (!type.getCallSignatures().length) return false;
    const files = declarationFiles(type);
    if (!files.length) return false;
    const local = files.some((file) => isLocal(file));
    const library = files.some(isLibraryFile);
    return library && !local;
  };

  const libraryTyped = (type: ts.Type): boolean => {
    if (type.isUnion()) {
      const parts = type.types.filter((part) => !(part.flags & ts.TypeFlags.Undefined) && !(part.flags & ts.TypeFlags.Null));
      return parts.length > 0 && parts.every(libraryTyped);
    }
    if (type.isIntersection()) return type.types.some(libraryTyped);
    if (isLibraryComponent(type) || declarationFiles(type).some(isLibraryFile)) return true;
    return typeArguments(type).some(libraryTyped);
  };

  const callbackReceiver = (param: ts.ParameterDeclaration) => {
    const fn = param.parent;
    if (!ts.isFunctionLike(fn)) return null;
    const call = fn.parent;
    if (!ts.isCallExpression(call) || !call.arguments.includes(fn as ts.Expression)) return null;
    if (!ts.isPropertyAccessExpression(call.expression) || !/^(map|forEach|filter|flatMap|find)$/.test(call.expression.name.text)) return null;
    return call.expression.expression;
  };

  const parameterOf = (decl: ts.Declaration): ts.ParameterDeclaration | null => {
    let node: ts.Node | undefined = decl;
    while (node && !ts.isParameter(node) && !ts.isSourceFile(node)) node = node.parent;
    return node && ts.isParameter(node) ? node : null;
  };

  const propArguments = (param: ts.ParameterDeclaration, paramName: string) => {
    const fn = param.parent;
    if (!ts.isFunctionLike(fn)) return [];
    const named = ts.isFunctionDeclaration(fn) && fn.name ? fn.name.text
      : ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name) ? fn.parent.name.text
      : null;
    if (!named || !paramName) return [];
    const values: ts.Expression[] = [];
    const visit = (node: ts.Node) => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === named) {
        for (const attr of node.attributes.properties) {
          if (!ts.isJsxAttribute(attr) || attr.name.getText() !== paramName || !attr.initializer) continue;
          if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) values.push(attr.initializer.expression);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(fn.getSourceFile());
    return values;
  };

  const assignedPropertyValues = (receiver: ts.Expression, prop: string, depth: number): ts.Expression[] => {
    const values: ts.Expression[] = [];
    const visitSource = (expr: ts.Expression, next: number) => {
      if (next > 8) return;
      if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr) || ts.isNonNullExpression(expr)) {
        visitSource(expr.expression, next + 1);
        return;
      }
      if (ts.isIdentifier(expr)) {
        const symbol = checker.getSymbolAtLocation(expr);
        const target = symbol && (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
        for (const decl of target?.declarations ?? []) {
          if (ts.isVariableDeclaration(decl) && decl.initializer) visitSource(decl.initializer, next + 1);
          const param = ts.isParameter(decl) ? decl : ts.isBindingElement(decl) ? parameterOf(decl) : null;
          if (param) {
            const mapped = callbackReceiver(param);
            if (mapped) visitSource(mapped, next + 1);
            const paramName = ts.isBindingElement(decl)
              ? (decl.propertyName ?? decl.name).getText()
              : ts.isIdentifier(param.name) ? param.name.text : "";
            for (const passed of propArguments(param, paramName)) visitSource(passed, next + 1);
          }
        }
        return;
      }
      if (ts.isArrayLiteralExpression(expr)) {
        for (const element of expr.elements) if (ts.isExpression(element)) visitSource(element, next + 1);
        return;
      }
      if (ts.isObjectLiteralExpression(expr)) {
        for (const property of expr.properties) {
          if (ts.isPropertyAssignment(property) && property.name.getText() === prop) values.push(property.initializer);
          if (ts.isShorthandPropertyAssignment(property) && property.name.text === prop) values.push(property.name);
        }
      }
    };
    visitSource(receiver, depth);
    return values;
  };

  const valueFromLibrary = (node: ts.Node, depth = 0): boolean => {
    if (depth > 8) return false;
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) return valueFromLibrary(node.expression, depth + 1);
    if (ts.isConditionalExpression(node)) return valueFromLibrary(node.whenTrue, depth + 1) && valueFromLibrary(node.whenFalse, depth + 1);
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(node.operatorToken.kind)) {
      return valueFromLibrary(node.left, depth + 1) && valueFromLibrary(node.right, depth + 1);
    }
    if (ts.isIdentifier(node)) return symbolFromLibrary(checker.getSymbolAtLocation(node), depth);
    if (ts.isPropertyAccessExpression(node) || ts.isPropertyAccessChain(node)) {
      const assigned = assignedPropertyValues(node.expression, node.name.text, depth);
      if (assigned.length && assigned.every((value) => valueFromLibrary(value, depth + 1))) return true;
      return symbolFromLibrary(checker.getSymbolAtLocation(node.name), depth) || libraryTyped(checker.getTypeAtLocation(node));
    }
    return libraryTyped(checker.getTypeAtLocation(node));
  };

  const symbolFromLibrary = (symbol: ts.Symbol | undefined, depth: number): boolean => {
    if (!symbol || depth > 8) return false;
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    const decls = [...(target.declarations ?? [])];
    if (target.valueDeclaration && !decls.includes(target.valueDeclaration)) decls.push(target.valueDeclaration);
    let sawLibrary = false;
    let sawHost = false;
    for (const decl of decls) {
      const file = decl.getSourceFile().fileName;
      if (isLibraryFile(file)) sawLibrary = true;
      if (ts.isPropertyAssignment(decl) && valueFromLibrary(decl.initializer, depth + 1)) sawLibrary = true;
      if (ts.isShorthandPropertyAssignment(decl) && valueFromLibrary(decl.name, depth + 1)) sawLibrary = true;
      if (ts.isVariableDeclaration(decl) && decl.initializer && valueFromLibrary(decl.initializer, depth + 1)) sawLibrary = true;
      if ((ts.isPropertySignature(decl) || ts.isPropertyDeclaration(decl) || ts.isParameter(decl) || ts.isBindingElement(decl)) && libraryTyped(checker.getTypeOfSymbolAtLocation(target, decl))) sawLibrary = true;
      if (isLocal(file) && (ts.isFunctionDeclaration(decl) || (ts.isVariableDeclaration(decl) && decl.initializer && (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer) || (ts.isCallExpression(decl.initializer) && isForwardRefOrMemo(decl.initializer)))))) {
        sawHost = true;
      }
    }
    return sawLibrary && !sawHost;
  };

  const typesForTag = (symbol: ts.Symbol | undefined, tag: ts.Node) => {
    const types = [checker.getTypeAtLocation(tag)];
    const decl = symbol && (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol).valueDeclaration;
    if (decl && ts.isVariableDeclaration(decl) && decl.initializer) types.push(checker.getTypeAtLocation(decl.initializer));
    return types;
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
          const types = typesForTag(symbol, tag);
          const child = resolve(symbol) ?? types.map((type) => resolveFromType(type)).find((item): item is Component => !!item) ?? null;
          if (child && child.decl !== c.decl) found.set(child.definition.id, { name: child.name, component: child });
          else if (!child) {
            const valueDecl = symbol && (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol).valueDeclaration;
            if (types.some(libraryTyped) || symbolFromLibrary(symbol, 0) || (valueDecl && ts.isVariableDeclaration(valueDecl) && valueDecl.initializer && valueFromLibrary(valueDecl.initializer))) return;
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
