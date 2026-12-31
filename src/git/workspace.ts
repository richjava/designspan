import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cacheHome, cloneDirectory, installDependencies, linkDirectory, linkOrCopyFile } from "../core/platform";
import { git, type Repo } from "./repo";

export function workspaceRoot(repo: Repo) {
  const key = createHash("sha1").update(repo.gitDir).digest("hex").slice(0, 12);
  return path.join(cacheHome(), key);
}

function lockHash(dir: string) {
  const file = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"].map((f) => path.join(dir, f)).find(fs.existsSync);
  return file ? createHash("sha1").update(fs.readFileSync(file)).digest("hex") : "none";
}

function dependencyHomes(repo: Repo) {
  return [...new Set([repo.appDir, repo.dir])];
}

function worktreeHome(repo: Repo, worktree: string, home: string) {
  return home === repo.dir ? worktree : repo.appPath(worktree);
}

function mountEnvFiles(from: string, to: string) {
  if (!fs.existsSync(from) || !fs.existsSync(to)) return;
  for (const name of fs.readdirSync(from)) {
    if (!/^\.env(\..+)?$/.test(name)) continue;
    const target = path.join(to, name);
    if (!fs.existsSync(target)) linkOrCopyFile(path.join(from, name), target);
  }
}

function hostModules(repo: Repo) {
  return dependencyHomes(repo).find((home) => fs.existsSync(path.join(home, "node_modules")));
}

export function prepareRenderWorkspace(repo: Repo, dir: string, commit: string) {
  repo.worktree(dir, commit);
  const stamp = path.join(dir, "..", `${path.basename(dir)}.deps`);
  const lockHome = dependencyHomes(repo).find((home) => lockHash(home) !== "none") ?? repo.appDir;
  const want = lockHash(lockHome);
  const host = hostModules(repo);
  const target = host ? path.join(worktreeHome(repo, dir, host), "node_modules") : path.join(repo.appPath(dir), "node_modules");
  if (!fs.existsSync(target) || !fs.existsSync(stamp) || fs.readFileSync(stamp, "utf8") !== want) {
    for (const home of dependencyHomes(repo)) {
      fs.rmSync(path.join(worktreeHome(repo, dir, home), "node_modules"), { recursive: true, force: true });
    }
    if (host && lockHash(host) === want) cloneDirectory(path.join(host, "node_modules"), target);
    else installDependencies(fs.existsSync(path.join(lockHome, "package.json")) ? worktreeHome(repo, dir, lockHome) : repo.appPath(dir));
    fs.writeFileSync(stamp, want);
  }
  for (const home of dependencyHomes(repo)) mountEnvFiles(home, worktreeHome(repo, dir, home));
}

export const MOUNTED = ["node_modules", "**/node_modules", ".env", ".env.*", "**/.env", "**/.env.*"];

export function prepareEditWorkspace(repo: Repo, dir: string, commit: string) {
  repo.worktree(dir, commit);
  git(dir, ["clean", "-fdq", "-e", "node_modules", "-e", ".env*"]);
  for (const home of dependencyHomes(repo)) {
    const host = path.join(home, "node_modules");
    const modules = path.join(worktreeHome(repo, dir, home), "node_modules");
    if (fs.existsSync(host) && !fs.existsSync(modules)) linkDirectory(host, modules);
    mountEnvFiles(home, worktreeHome(repo, dir, home));
  }
}

export function scopedGeneratedFiles(repo: Repo, files: string[] = []) {
  if (!repo.appRel) return files;
  return files.map((file) => (file.startsWith("**/") ? file : `${repo.appRel}/${file}`));
}

export function moveWorkspace(dir: string, commit: string) {
  git(dir, ["checkout", "-q", "--force", "--detach", commit]);
}
