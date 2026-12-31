import ts from "typescript";

const HOC = /(^|\.)(forwardRef|memo)$/;

export function unwrapComponentExpression(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (ts.isCallExpression(current) && HOC.test(current.expression.getText()) && current.arguments[0]) {
    current = current.arguments[0];
  }
  return current;
}

export function isLazyOrDynamic(expr: ts.CallExpression) {
  return /lazy|dynamic/.test(expr.expression.getText());
}

export function isForwardRefOrMemo(expr: ts.CallExpression) {
  return HOC.test(expr.expression.getText()) && expr.arguments.length > 0;
}

export function componentFunction(decl: ts.Declaration): ts.SignatureDeclaration | null {
  if (ts.isFunctionDeclaration(decl) || ts.isFunctionExpression(decl) || ts.isArrowFunction(decl)) return decl;
  if (ts.isExportAssignment(decl)) return componentFunctionFromExpression(decl.expression);
  if (ts.isVariableDeclaration(decl) && decl.initializer) return componentFunctionFromExpression(decl.initializer);
  return null;
}

export function componentFunctionFromExpression(expr: ts.Expression): ts.SignatureDeclaration | null {
  const inner = unwrapComponentExpression(expr);
  return ts.isArrowFunction(inner) || ts.isFunctionExpression(inner) ? inner : null;
}
