import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { AGENTS_POINTER, initProject } from "../src/core/config";
import { removeCockpit } from "../src/core/remove";
import { Store } from "../src/core/state/store";
import { DESIGN, VariationService } from "../src/core/variations/service";
import { Repo } from "../src/git/repo";
import { workspaceRoot } from "../src/git/workspace";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "app", parentId: null, children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "app", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
  },
};

describe("remove", () => {
  let tmp: string, dir: string, cache: string, previousCache: string | undefined;
  let repo: Repo, store: Store, service: VariationService;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-rm-")));
    dir = path.join(tmp, "repo");
    cache = path.join(tmp, "cache");
    previousCache = process.env.COCKPIT_CACHE_DIR;
    process.env.COCKPIT_CACHE_DIR = cache;
    fs.mkdirSync(dir);
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Dev");
    git("config", "user.email", "dev@example.com");
    git("config", "commit.gpgsign", "false");
    fs.writeFileSync(path.join(dir, "card.tsx"), "card\n");
    fs.writeFileSync(path.join(dir, "package.json"), "{}\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    fs.writeFileSync(path.join(dir, "AGENTS.md"), "Keep these project instructions.\n");
    initProject(dir, "nextjs");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    service = new VariationService({ repo, store, root: workspaceRoot(repo), architecture: () => model });
  });

  afterEach(() => {
    try { store.close(); } catch {}
    if (previousCache === undefined) delete process.env.COCKPIT_CACHE_DIR;
    else process.env.COCKPIT_CACHE_DIR = previousCache;
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("removes cockpit files and keeps existing agent instructions", async () => {
    store.close();
    await removeCockpit(dir);
    expect(fs.existsSync(path.join(dir, ".cockpit"))).toBe(false);
    expect(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")).toBe("Keep these project instructions.\n");
    expect(fs.readFileSync(path.join(dir, "card.tsx"), "utf8")).toBe("card\n");
  });

  it("refuses to discard unapplied design changes unless forced", async () => {
    fs.writeFileSync(path.join(service.openEdit(DESIGN, "card"), "card.tsx"), "new\n");
    service.finishEdit(DESIGN, "Edit card");
    store.close();
    await expect(removeCockpit(dir)).rejects.toThrow("uncommitted changes");
    expect(fs.existsSync(path.join(dir, ".cockpit"))).toBe(true);
    expect(fs.readFileSync(path.join(dir, "card.tsx"), "utf8")).toBe("card\n");
    await removeCockpit(dir, { force: true });
    expect(fs.existsSync(path.join(dir, ".cockpit"))).toBe(false);
    expect(fs.readFileSync(path.join(dir, "card.tsx"), "utf8")).toBe("card\n");
    expect(repo.refs("refs/cockpit")).toEqual([]);
  });

  it("keeps applied changes and removes remaining variation workspaces", async () => {
    const { variations } = service.createExploration("card", "Cleaner", [{ name: "Compact" }, { name: "Wide" }]);
    fs.writeFileSync(path.join(service.openEdit(variations[0]!.id, "card"), "card.tsx"), "Compact\n");
    service.finishEdit(variations[0]!.id, "Compact");
    fs.writeFileSync(path.join(service.openEdit(variations[1]!.id, "card"), "card.tsx"), "Wide\n");
    service.finishEdit(variations[1]!.id, "Wide");
    service.choose(variations[0]!.id);
    expect(service.apply().status).toBe("applied");
    expect(fs.readFileSync(path.join(dir, "card.tsx"), "utf8")).toBe("Compact\n");
    const root = workspaceRoot(repo);
    expect(fs.existsSync(root)).toBe(true);
    store.close();
    await removeCockpit(dir);
    expect(fs.readFileSync(path.join(dir, "card.tsx"), "utf8")).toBe("Compact\n");
    expect(fs.existsSync(path.join(dir, ".cockpit"))).toBe(false);
    expect(fs.existsSync(path.join(repo.gitDir, "cockpit"))).toBe(false);
    expect(repo.refs("refs/cockpit")).toEqual([]);
    expect(fs.existsSync(root)).toBe(false);
    expect(repo.run("worktree", "list")).not.toContain(root);
  });

  it("deletes an AGENTS.md file that only contained the cockpit pointer", async () => {
    fs.rmSync(path.join(dir, "AGENTS.md"));
    initProject(dir, "nextjs");
    expect(fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")).toBe(`${AGENTS_POINTER}\n`);
    store.close();
    await removeCockpit(dir);
    expect(fs.existsSync(path.join(dir, "AGENTS.md"))).toBe(false);
  });
});
