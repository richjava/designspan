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

function mountEnvFiles(repo: Repo, dir: string) {
  for (const name of fs.readdirSync(repo.dir)) {
    if (!/^\.env(\..+)?$/.test(name)) continue;
    const target = path.join(dir, name);
    if (!fs.existsSync(target)) linkOrCopyFile(path.join(repo.dir, name), target);
  }
}

export function prepareRenderWorkspace(repo: Repo, dir: string, commit: string) {
  repo.worktree(dir, commit);
  const modules = path.join(dir, "node_modules");
  const stamp = path.join(dir, "..", `${path.basename(dir)}.deps`);
  const want = lockHash(dir);
  if (!fs.existsSync(modules) || !fs.existsSync(stamp) || fs.readFileSync(stamp, "utf8") !== want) {
    fs.rmSync(modules, { recursive: true, force: true });
    const host = path.join(repo.dir, "node_modules");
    if (fs.existsSync(host) && lockHash(repo.dir) === want) cloneDirectory(host, modules);
    else installDependencies(dir);
    fs.writeFileSync(stamp, want);
  }
  mountEnvFiles(repo, dir);
}

export const MOUNTED = ["node_modules", "**/node_modules", ".env", ".env.*", "**/.env", "**/.env.*"];

export function prepareEditWorkspace(repo: Repo, dir: string, commit: string) {
  repo.worktree(dir, commit);
  git(dir, ["clean", "-fdq", "-e", "node_modules", "-e", ".env*"]);
  const host = path.join(repo.dir, "node_modules");
  const modules = path.join(dir, "node_modules");
  if (fs.existsSync(host) && !fs.existsSync(modules)) linkDirectory(host, modules);
  mountEnvFiles(repo, dir);
}

export function moveWorkspace(dir: string, commit: string) {
  git(dir, ["checkout", "-q", "--force", "--detach", commit]);
}
