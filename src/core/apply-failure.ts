export interface ApplyIssue {
  file: string;
  line?: number;
  rule?: string;
  message: string;
}

const HOOK = /husky|pre-commit|lint-staged|eslint|prettier/i;
const FILE = /\.(?:[cm]?[jt]sx?|json|md|yml|yaml|css)$/i;

function stripAnsi(text: string) {
  return text.replace(/\u001b\[[0-9;]*m/g, "");
}

function projectPath(file: string) {
  const normalised = file.replace(/\\/g, "/").replace(/^["']|["']$/g, "");
  const cockpit = normalised.lastIndexOf("/.cockpit/");
  if (cockpit >= 0) return normalised.slice(cockpit + 1);
  const apply = normalised.lastIndexOf("/apply/");
  if (apply >= 0) return normalised.slice(apply + "/apply/".length);
  if (normalised.startsWith(".cockpit/")) return normalised;
  return normalised.split("/").slice(-3).join("/");
}

export function applyIssues(message: string): ApplyIssue[] {
  const issues: ApplyIssue[] = [];
  let file: string | undefined;
  for (const raw of stripAnsi(message).split(/\r?\n/)) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (FILE.test(trimmed) && !trimmed.includes(" ") && !trimmed.startsWith("[")) {
      file = projectPath(trimmed);
      continue;
    }
    const eslint = trimmed.match(/^(\d+):(\d+)\s+(?:error|warning)\s+(.+?)(?:\s{2,}(\S+))?$/);
    if (eslint && file) {
      issues.push({ file, line: Number(eslint[1]), message: eslint[3]!.trim(), rule: eslint[4] });
    }
  }
  return issues;
}

export function canFixApplyFailure(message: string) {
  return applyIssues(message).length > 0 || HOOK.test(message);
}

export function formatApplyIssue(issue: ApplyIssue) {
  const where = issue.line ? `${issue.file}:${issue.line}` : issue.file;
  return issue.rule ? `${where}  ${issue.rule}  ${issue.message}` : `${where}  ${issue.message}`;
}

export function summarizeApplyFailure(message: string) {
  const issues = applyIssues(message);
  if (!issues.length) return { issues, text: message };
  return {
    issues,
    text: ["The project's commit hook reported these errors.", ...issues.map(formatApplyIssue)].join("\n"),
  };
}

export function fixApplyFailureMessage(message: string) {
  const summary = summarizeApplyFailure(message);
  return [
    "The design couldn't be committed because the project's commit hook failed. Fix the files so Commit can succeed. Work on the design line. Change product UI only when an error is in a product file. Preview harnesses and specimens must pass the host project's lint: nest children, escape JSX text, and keep the files valid after Prettier.",
    "",
    summary.issues.length ? summary.issues.map(formatApplyIssue).join("\n") : summary.text,
  ].join("\n");
}
