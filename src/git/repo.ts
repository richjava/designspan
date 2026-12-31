import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gitLines, gitText, posixPath } from "../core/platform";

const IDENTITY = {
  GIT_AUTHOR_NAME: "Cockpit",
  GIT_AUTHOR_EMAIL: "cockpit@localhost",
  GIT_COMMITTER_NAME: "Cockpit",
  GIT_COMMITTER_EMAIL: "cockpit@localhost",
};

export class GitError extends Error {}

export function git(cwd: string, args: string[], env: Record<string, string> = {}, input?: string) {
  try {
    return gitText(execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...env }, input, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, windowsHide: true }));
  } catch (error) {
    const e = error as { stderr?: string; stdout?: string; message: string };
    throw new GitError([e.stderr, e.stdout].map((x) => x?.trim()).filter(Boolean).join("\n") || e.message);
  }
}

export function withIndex<T>(fn: (env: Record<string, string>) => T): T {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-index-"));
  try {
    return fn({ GIT_INDEX_FILE: path.join(tmp, "index") });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export const lines = (out: string) => out.split("\0").filter(Boolean);

export class Repo {
  readonly dir: string;
  readonly gitDir: string;
  readonly appDir: string;
  readonly appRel: string;

  constructor(appDir: string) {
    this.appDir = fs.realpathSync(appDir);
    try {
      this.dir = fs.realpathSync(git(this.appDir, ["rev-parse", "--show-toplevel"]));
    } catch {
      throw new GitError("This project is not a Git repository. Initialise one with git init and make a first commit.");
    }
    const relative = posixPath(path.relative(this.dir, this.appDir));
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new GitError("The Next.js app must be inside its Git repository.");
    }
    this.appRel = relative === "." ? "" : relative;
    this.gitDir = path.resolve(this.dir, git(this.dir, ["rev-parse", "--git-common-dir"]));
  }

  appPath(root = this.dir) {
    return this.appRel ? path.join(root, this.appRel) : root;
  }

  repoFile(file: string) {
    return this.appRel ? `${this.appRel}/${file}` : file;
  }

  run(...args: string[]) {
    return git(this.dir, args);
  }

  assertUsable() {
    for (const marker of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG", "rebase-merge", "rebase-apply"]) {
      if (fs.existsSync(path.join(this.gitDir, marker))) throw new GitError("Git is in the middle of another operation. Finish or abort it, then start the cockpit again.");
    }
    try {
      this.run("rev-parse", "--verify", "HEAD");
    } catch {
      throw new GitError("This repository has no commits yet. Make a first commit, then start the cockpit again.");
    }
    return this.branch();
  }

  branch() {
    try {
      return this.run("symbolic-ref", "--short", "-q", "HEAD");
    } catch {
      throw new GitError("Git is not on a branch. Check out a branch, then start the cockpit again.");
    }
  }

  head() {
    return this.run("rev-parse", "HEAD");
  }

  ref(name: string) {
    try {
      return this.run("rev-parse", "--verify", "-q", `${name}^{commit}`);
    } catch {
      return null;
    }
  }

  setRef(name: string, commit: string) {
    this.run("update-ref", name, commit);
  }

  tree(commit: string) {
    return this.run("rev-parse", `${commit}^{tree}`);
  }

  commitTree(tree: string, parent: string, message: string) {
    return git(this.dir, ["commit-tree", tree, "-p", parent, "-m", message], IDENTITY);
  }

  deleteRef(name: string) {
    this.run("update-ref", "-d", name);
  }

  refs(prefix: string) {
    return gitLines(this.run("for-each-ref", "--format=%(refname)", prefix));
  }

  worktreeTree(dir: string, parent: string, exclude: string[] = []) {
    return withIndex((env) => {
      git(dir, ["read-tree", parent], env);
      git(dir, ["add", "-A"], env);
      if (exclude.length) git(dir, ["reset", "-q", parent, "--", ...exclude.map((p) => `:(glob)${p}`)], env);
      return git(dir, ["write-tree"], env);
    });
  }

  snapshot(parent: string) {
    const tree = this.worktreeTree(this.dir, parent);
    return tree === this.tree(parent) ? parent : this.commitTree(tree, parent, "Cockpit snapshot");
  }

  indexTree() {
    return withIndex((env) => {
      fs.copyFileSync(path.resolve(this.dir, this.run("rev-parse", "--git-path", "index")), env.GIT_INDEX_FILE!);
      return git(this.dir, ["write-tree"], env);
    });
  }

  changedFiles(from: string, to: string) {
    return lines(git(this.dir, ["diff", "--name-only", "--no-renames", "-z", from, to]));
  }

  diff(from: string, to: string) {
    return git(this.dir, ["diff", "--no-renames", from, to]);
  }

  mergeResult(base: string, ours: string, theirs: string): { tree: string } | { conflicts: string[] } {
    const o = this.commitTree(this.tree(ours), base, "ours");
    const t = this.commitTree(this.tree(theirs), base, "theirs");
    const res = spawnSync("git", ["merge-tree", "--write-tree", "--name-only", "--no-messages", "-z", o, t], { cwd: this.dir, encoding: "utf8", windowsHide: true });
    const [tree, ...files] = lines(res.stdout ?? "");
    if (res.status === 0 && tree) return { tree };
    if (res.status !== 1) throw new GitError(res.stderr?.trim() || "Git could not merge these changes.");
    return { conflicts: files.length ? [...new Set(files)] : this.changedFiles(base, theirs) };
  }

  merge(base: string, ours: string, theirs: string): string | null {
    const result = this.mergeResult(base, ours, theirs);
    return "tree" in result ? result.tree : null;
  }

  replaceFiles(tree: string, from: string, files: string[]) {
    return withIndex((env) => {
      git(this.dir, ["read-tree", tree], env);
      for (const file of files) {
        const entry = git(this.dir, ["--literal-pathspecs", "ls-tree", "-z", from, "--", file]).split("\0")[0];
        if (entry) {
          const [mode, , sha] = entry.split("\t")[0]!.split(" ");
          git(this.dir, ["update-index", "--add", "--cacheinfo", `${mode},${sha},${file}`], env);
        } else {
          git(this.dir, ["update-index", "--force-remove", "--", file], env);
        }
      }
      return git(this.dir, ["write-tree"], env);
    });
  }

  removeWorktree(dir: string) {
    if (fs.existsSync(dir)) this.run("worktree", "remove", "--force", dir);
    this.run("worktree", "prune");
  }

  worktree(dir: string, commit: string) {
    if (fs.existsSync(path.join(dir, ".git"))) {
      git(dir, ["checkout", "-q", "--force", "--detach", commit]);
      return;
    }
    this.run("worktree", "prune");
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    this.run("worktree", "add", "-q", "--detach", dir, commit);
  }
}
