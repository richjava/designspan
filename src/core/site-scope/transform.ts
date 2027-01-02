import ts from "typescript";
import type { SiteMarks } from "./marks";

const SCOPE = "CockpitScope";

function scriptKind(file: string) {
  if (file.endsWith(".jsx") || file.endsWith(".js")) return ts.ScriptKind.JSX;
  return ts.ScriptKind.TSX;
}

function isDirective(stmt: ts.Statement) {
  return ts.isExpressionStatement(stmt) && ts.isStringLiteral(stmt.expression);
}

function scopeImport(fromFile: string) {
  const parts = fromFile.split("/").filter(Boolean);
  const up = parts.length > 1 ? "../".repeat(parts.length - 1) : "./";
  return `${up}.cockpit/site-scope`;
}

function insertImport(source: string, file: string) {
  if (source.includes(`from ${JSON.stringify(scopeImport(file))}`) || source.includes(".cockpit/site-scope")) return source;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKind(file));
  const line = `import { ${SCOPE} } from ${JSON.stringify(scopeImport(file))};\n`;
  let at = 0;
  for (const stmt of sf.statements) {
    if (isDirective(stmt) || ts.isImportDeclaration(stmt)) at = stmt.end;
    else break;
  }
  const prefix = at === 0 || source[at - 1] === "\n" ? "" : "\n";
  return source.slice(0, at) + prefix + line + source.slice(at);
}

function alreadyScoped(node: ts.Node) {
  const parent = node.parent;
  if ((ts.isJsxElement(parent) || ts.isJsxSelfClosingElement(parent)) && (ts.isJsxElement(parent) ? parent.openingElement.tagName.getText() : parent.tagName.getText()) === SCOPE) return true;
  if (ts.isJsxElement(parent) && parent.openingElement.tagName.getText() === SCOPE) return true;
  return false;
}

function wrap(source: string, start: number, end: number, id: string) {
  return `${source.slice(0, start)}<${SCOPE} id=${JSON.stringify(id)}>${source.slice(start, end)}</${SCOPE}>${source.slice(end)}`;
}

function addRootAttr(source: string, opening: ts.JsxOpeningLikeElement, id: string) {
  if (opening.attributes.properties.some((attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "data-cockpit-node")) return source;
  const insertAt = opening.attributes.end;
  return `${source.slice(0, insertAt)} data-cockpit-node=${JSON.stringify(id)}${source.slice(insertAt)}`;
}

function componentBody(node: ts.Node): ts.ConciseBody | ts.FunctionBody | undefined {
  if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node)) return node.body;
  return undefined;
}

function exportedComponents(sf: ts.SourceFile) {
  const found: { name: string; body: ts.ConciseBody | ts.FunctionBody }[] = [];
  const consider = (name: string, node: ts.Node) => {
    const body = componentBody(node);
    if (body) found.push({ name, body });
  };
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword)) {
      const isDefault = stmt.modifiers.some((mod) => mod.kind === ts.SyntaxKind.DefaultKeyword);
      consider(isDefault ? "default" : stmt.name.text, stmt);
    }
    if (ts.isVariableStatement(stmt) && stmt.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        let init: ts.Expression = decl.initializer;
        while (ts.isCallExpression(init) && init.arguments[0]) init = init.arguments[0]!;
        consider(decl.name.text, init);
      }
    }
    if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
      let expr: ts.Expression = stmt.expression;
      while (ts.isCallExpression(expr) && expr.arguments[0]) expr = expr.arguments[0]!;
      consider("default", expr);
    }
  }
  return found;
}

function unwrapExpr(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  return current;
}

function rootTarget(body: ts.ConciseBody | ts.FunctionBody): ts.Expression | null {
  if (!ts.isBlock(body)) return unwrapExpr(body);
  let found: ts.Expression | null = null;
  const visit = (node: ts.Node) => {
    if (found) return;
    if (ts.isReturnStatement(node) && node.expression) found = unwrapExpr(node.expression);
    if (!ts.isFunctionLike(node) || node === body.parent) ts.forEachChild(node, visit);
  };
  visit(body);
  return found;
}

function innermostUsage(sf: ts.SourceFile, marks: NonNullable<SiteMarks["files"][string]>): { start: number; end: number; id: string } | null {
  let best: { start: number; end: number; id: string } | null = null;
  const visit = (node: ts.Node) => {
    if ((ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) && !alreadyScoped(node)) {
      const tag = (ts.isJsxElement(node) ? node.openingElement.tagName : node.tagName).getText();
      const usage = marks.usages.find((item) => item.tags.includes(tag));
      if (usage && (!best || node.getStart() >= best.start)) best = { start: node.getStart(), end: node.end, id: usage.id };
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return best;
}

function applyRoot(source: string, file: string, id: string) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKind(file));
  const exported = exportedComponents(sf);
  const target = exported.find((item) => item.name === "default") ?? exported[0];
  if (!target) return source;
  const expr = rootTarget(target.body);
  if (!expr) return source;
  if (ts.isJsxElement(expr) && expr.openingElement.tagName.getText() === SCOPE) return source;
  if (ts.isJsxElement(expr) || ts.isJsxSelfClosingElement(expr)) {
    const opening = ts.isJsxElement(expr) ? expr.openingElement : expr;
    const tag = opening.tagName.getText();
    if (tag === "html" || tag === "body") return addRootAttr(source, opening, id);
  }
  if (ts.isJsxElement(expr) || ts.isJsxSelfClosingElement(expr) || ts.isJsxFragment(expr)) {
    return wrap(source, expr.getStart(), expr.end, id);
  }
  return source;
}

export function transformSiteSource(source: string, file: string, marks: SiteMarks) {
  const fileMarks = marks.files[file];
  if (!fileMarks) return source;
  let next = source;
  for (let i = 0; i < 200; i++) {
    const sf = ts.createSourceFile(file, next, ts.ScriptTarget.Latest, true, scriptKind(file));
    const usage = innermostUsage(sf, fileMarks);
    if (!usage) break;
    next = wrap(next, usage.start, usage.end, usage.id);
  }
  if (fileMarks.root) next = applyRoot(next, file, fileMarks.root);
  return next === source ? source : insertImport(next, file);
}
