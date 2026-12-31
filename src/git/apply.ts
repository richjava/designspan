import fs from "node:fs";
import path from "node:path";
import type { ApplyOptions, ApplyResult } from "../core/variations/types";
import { gitHooksPath, linkDirectory } from "../core/platform";
import { git, type Repo } from "./repo";

export interface ApplyIntent {
  lineId: string;
  branch: string;
  head: string;
  commit: string;
  before?: string;
  worktree?: string;
  index?: string;
}

export interface ApplyInput {
  lineId: string;
  sourceBranch: string;
  base: string;
  snapshot: string;
  design: string;
  message: string;
  scratch: string;
  options: ApplyOptions;
}

type Prepared = { intent: ApplyIntent } | { result: Exclude<ApplyResult, { status: "applied" }> };

export function prepareApply(repo: Repo, input: ApplyInput): Prepared {
  const { snapshot, design, options } = input;
  const checkedOut = repo.assertUsable();
  if (checkedOut !== input.sourceBranch && !options.target) {
    return { result: { status: "other-branch", original: input.sourceBranch, current: checkedOut } };
  }
  const branch = options.target === "current" ? checkedOut : input.sourceBranch;
  const head = repo.ref(`refs/heads/${branch}`);
  if (!head) return { result: { status: "failed", message: `The branch ${branch} no longer exists.` } };
  const live = branch === checkedOut;

  const before = live ? repo.snapshot(head) : head;
  if (live) repo.setRef(`refs/cockpit/${input.lineId}/recovery`, before);

  let included: string[] = [];
  let commitMerge = repo.mergeResult(snapshot, head, design);
  if ("conflicts" in commitMerge) {
    const files = commitMerge.conflicts;
    const moved = head !== input.base && repo.merge(snapshot, input.base, design) !== null;
    const overlap = !moved && repo.merge(snapshot, before, design) !== null && files.every((f) => repo.changedFiles(head, snapshot).includes(f));
    if (!overlap) {
      return { result: { status: "conflict", files, message: `${branch} has changed in the same places as the design. Nothing was applied.` } };
    }
    if (!options.includeUncommitted) return { result: { status: "overlap", files } };
    included = files;
    const withWork = repo.commitTree(repo.replaceFiles(repo.tree(head), snapshot, files), head, "Include uncommitted work");
    commitMerge = repo.mergeResult(snapshot, withWork, design);
    if ("conflicts" in commitMerge) return { result: { status: "conflict", files: commitMerge.conflicts, message: "These changes overlap with other work. Nothing was applied." } };
  }

  let worktree: string | undefined;
  let index: string | undefined;
  if (live) {
    const indexTree = repo.indexTree();
    const indexCommit = repo.commitTree(included.length ? repo.replaceFiles(indexTree, snapshot, included) : indexTree, head, "Index");
    const w = repo.mergeResult(snapshot, before, design);
    const i = repo.mergeResult(snapshot, indexCommit, design);
    const bad = "conflicts" in w ? w : "conflicts" in i ? i : null;
    if (bad) return { result: { status: "conflict", files: bad.conflicts, message: "Your uncommitted changes conflict with the design. Nothing was applied." } };
    worktree = (w as { tree: string }).tree;
    index = (i as { tree: string }).tree;
  }

  let commit: string;
  try {
    commit = commitWithHooks(repo, input.scratch, head, commitMerge.tree, input.message);
  } catch (error) {
    return { result: { status: "failed", message: (error as Error).message } };
  }

  const committed = repo.tree(commit);
  if (live && committed !== commitMerge.tree) {
    const planned = repo.commitTree(commitMerge.tree, head, "Planned");
    const actual = repo.commitTree(committed, planned, "Committed");
    const w = repo.merge(planned, repo.commitTree(worktree!, planned, "Worktree"), actual);
    const i = repo.merge(planned, repo.commitTree(index!, planned, "Index"), actual);
    if (!w || !i) return { result: { status: "conflict", files: repo.changedFiles(planned, actual), message: "A Git hook changed files that conflict with your uncommitted work. Nothing was applied." } };
    worktree = w;
    index = i;
  }

  return { intent: { lineId: input.lineId, branch, head, commit, before: live ? before : undefined, worktree, index } };
}

function commitWithHooks(repo: Repo, dir: string, head: string, tree: string, message: string) {
  repo.removeWorktree(dir);
  repo.worktree(dir, head);
  try {
    for (const home of [repo.appDir, repo.dir]) {
      const modules = path.join(home, "node_modules");
      const target = path.join(home === repo.dir ? dir : repo.appPath(dir), "node_modules");
      if (fs.existsSync(modules) && !fs.existsSync(target)) linkDirectory(modules, target);
    }
    git(dir, ["read-tree", "-m", "-u", head, tree]);
    const hooks = path.resolve(repo.dir, repo.run("rev-parse", "--git-path", "hooks"));
    git(dir, ["-c", `core.hooksPath=${gitHooksPath(hooks)}`, "commit", "-q", "--allow-empty", "-m", message]);
    const commit = git(dir, ["rev-parse", "HEAD"]);
    if (repo.changedFiles(head, commit).includes("node_modules")) throw new Error("A Git hook tried to commit node_modules. Nothing was applied.");
    return commit;
  } finally {
    repo.removeWorktree(dir);
  }
}

export function finishApply(repo: Repo, intent: ApplyIntent) {
  const ref = `refs/heads/${intent.branch}`;
  if (repo.ref(ref) === intent.head) {
    if (intent.before && repo.worktreeTree(repo.dir, intent.before) !== repo.tree(intent.before)) throw new Error("Your files changed while applying. Try again.");
    repo.run("update-ref", "-m", "cockpit: apply design", ref, intent.commit, intent.head);
  }
  if (repo.ref(ref) !== intent.commit) throw new Error(`${intent.branch} changed while applying.`);
  if (intent.before && intent.worktree && intent.index) {
    const from = repo.tree(intent.before);
    const now = repo.worktreeTree(repo.dir, intent.before);
    if (now === intent.worktree) {
      repo.run("read-tree", intent.index);
      return;
    }
    if (now !== from) throw new Error("Your files changed while applying. The design was committed, and your earlier files are kept in refs/cockpit.");
    repo.run("read-tree", from);
    try {
      repo.run("update-index", "-q", "--refresh");
    } catch {}
    repo.run("read-tree", "-m", "-u", from, intent.worktree);
    repo.run("read-tree", intent.index);
    try {
      repo.run("update-index", "-q", "--refresh");
    } catch {}
  }
}
