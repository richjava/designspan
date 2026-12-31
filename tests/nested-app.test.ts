import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { Store } from "../src/core/state/store";
import { DESIGN, VariationService } from "../src/core/variations/service";
import { Repo } from "../src/git/repo";
import { prepareEditWorkspace, prepareRenderWorkspace, workspaceRoot } from "../src/git/workspace";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "web", parentId: null, children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "app", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
  },
};

describe("nested Next.js app", () => {
  let tmp: string, repoDir: string, appDir: string, cache: string, previousCache: string | undefined;
  let repo: Repo, store: Store, service: VariationService;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repoDir, encoding: "utf8" }).trim();

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-nested-")));
    repoDir = path.join(tmp, "repo");
    appDir = path.join(repoDir, "frontend");
    cache = path.join(tmp, "cache");
    previousCache = process.env.COCKPIT_CACHE_DIR;
    process.env.COCKPIT_CACHE_DIR = cache;
    fs.mkdirSync(appDir, { recursive: true });
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Dev");
    git("config", "user.email", "dev@example.com");
    git("config", "commit.gpgsign", "false");
    fs.writeFileSync(path.join(repoDir, "README.md"), "repo\n");
    fs.writeFileSync(path.join(appDir, "card.tsx"), "card\n");
    fs.writeFileSync(path.join(appDir, "package.json"), "{}\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    fs.mkdirSync(path.join(appDir, "node_modules"));
    fs.writeFileSync(path.join(appDir, "node_modules", "x"), "x");
    fs.appendFileSync(path.join(repoDir, ".git/info/exclude"), "node_modules/\n");
    repo = new Repo(appDir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    service = new VariationService({ repo, store, root: workspaceRoot(repo), architecture: () => model, generatedFiles: [".next/**", "next-env.d.ts"] });
  });

  afterEach(() => {
    store.close();
    if (previousCache === undefined) delete process.env.COCKPIT_CACHE_DIR;
    else process.env.COCKPIT_CACHE_DIR = previousCache;
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("opens the Git repository from the app subdirectory", () => {
    expect(repo.dir).toBe(repoDir);
    expect(repo.appDir).toBe(appDir);
    expect(repo.appRel).toBe("frontend");
    expect(repo.appPath()).toBe(appDir);
  });

  it("returns the app directory as the edit workspace and keeps in-scope files in scope", () => {
    const workspace = service.openEdit(DESIGN, "card");
    expect(workspace).toBe(fs.realpathSync(path.join(workspaceRoot(repo), "edit-0", "frontend")));
    fs.writeFileSync(path.join(workspace, "card.tsx"), "new\n");
    const { commit } = service.finishEdit(DESIGN, "Edit card");
    expect(repo.changedFiles(service.line.snapshot, commit)).toEqual(["frontend/card.tsx"]);
    expect(service.state().pending).toBe(1);
    const variation = service.createExploration("card", "Cleaner", [{ name: "Compact" }]).variations[0]!;
    const edit = service.openEdit(variation.id, "card");
    fs.writeFileSync(path.join(edit, "card.tsx"), "Compact\n");
    service.finishEdit(variation.id, "Compact card");
    expect(service.variation(variation.id).outOfScope).toEqual([]);
  });

  it("mounts app dependencies into the nested worktree path", () => {
    const worktree = path.join(workspaceRoot(repo), "design");
    prepareRenderWorkspace(repo, worktree, service.line.current);
    expect(fs.existsSync(path.join(worktree, "frontend", "node_modules", "x"))).toBe(true);
    const edit = path.join(workspaceRoot(repo), "edit-deps");
    prepareEditWorkspace(repo, edit, service.line.current);
    expect(fs.existsSync(path.join(edit, "frontend", "node_modules", "x"))).toBe(true);
  });
});
