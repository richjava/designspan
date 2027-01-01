import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { gitLines, isUnder, samePath } from "./platform";
import { GitError, Repo } from "../git/repo";
import { workspaceRoot } from "../git/workspace";
import { AGENTS_POINTER, PREVIOUS_AGENTS_POINTER, cockpitDir } from "./config";
import { connectionFile } from "./connection";

export interface RemoveOptions {
  force?: boolean;
}

export async function removeCockpit(projectDir: string, options: RemoveOptions = {}) {
  const dir = fs.realpathSync(projectDir);
  let repo: Repo | undefined;
  try {
    repo = new Repo(dir);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
  }
  if (repo && await cockpitRunning(repo.gitDir)) throw new Error("Stop the cockpit before removing it.");
  if (repo && !options.force && unappliedDesign(repo)) {
    throw new Error("The design line has uncommitted changes. Commit them first, or run designspan remove --force to discard them.");
  }
  if (repo) {
    removeWorktrees(repo);
    for (const ref of repo.refs("refs/cockpit")) repo.deleteRef(ref);
    fs.rmSync(path.join(repo.gitDir, "cockpit"), { recursive: true, force: true });
    fs.rmSync(workspaceRoot(repo), { recursive: true, force: true });
  }
  fs.rmSync(cockpitDir(dir), { recursive: true, force: true });
  restoreAgents(dir);
}

function unappliedDesign(repo: Repo) {
  for (const design of repo.refs("refs/cockpit").filter((ref) => ref.endsWith("/design"))) {
    const snapshot = repo.ref(design.replace(/\/design$/, "/snapshot"));
    const current = repo.ref(design);
    if (current && snapshot && repo.tree(current) !== repo.tree(snapshot)) return true;
  }
  return false;
}

function removeWorktrees(repo: Repo) {
  const root = workspaceRoot(repo);
  for (const worktree of listWorktrees(repo)) {
    if (samePath(worktree, repo.dir)) continue;
    if (isUnder(root, worktree)) repo.removeWorktree(worktree);
  }
}

function listWorktrees(repo: Repo) {
  return gitLines(repo.run("worktree", "list", "--porcelain")).flatMap((line) => line.startsWith("worktree ") ? [line.slice("worktree ".length)] : []);
}

function restoreAgents(projectDir: string) {
  const file = path.join(projectDir, "AGENTS.md");
  if (!fs.existsSync(file)) return;
  const current = fs.readFileSync(file, "utf8");
  if (current.trim() === AGENTS_POINTER || current.trim() === PREVIOUS_AGENTS_POINTER) {
    fs.rmSync(file);
    return;
  }
  const stripped = [AGENTS_POINTER, PREVIOUS_AGENTS_POINTER].reduce((text, pointer) => text.replace(`\n\n${pointer}\n`, "\n").replace(`${pointer}\n`, "").replace(pointer, ""), current);
  if (stripped !== current) fs.writeFileSync(file, stripped.replace(/\s*$/, "\n"));
}

async function cockpitRunning(gitDir: string) {
  const file = connectionFile(gitDir);
  if (!fs.existsSync(file)) return false;
  try {
    const { port } = JSON.parse(fs.readFileSync(file, "utf8")) as { port?: number };
    return typeof port === "number" ? await portOpen(port) : false;
  } catch {
    return false;
  }
}

function portOpen(port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}
