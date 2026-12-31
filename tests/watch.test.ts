import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { Store } from "../src/core/state/store";
import { VariationService } from "../src/core/variations/service";
import { watchHost } from "../src/core/watch";
import { Repo } from "../src/git/repo";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: { app: { id: "app", type: "application", name: "app", parentId: null, children: [] } },
};

describe("host watching", () => {
  let dir: string;
  let repo: Repo;
  let store: Store;
  let service: VariationService;
  let stop: (() => void) | undefined;
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
  const write = (file: string, text: string) => fs.writeFileSync(path.join(dir, file), text);

  const waitFor = async (check: () => boolean, ms = 8000) => {
    const started = Date.now();
    while (Date.now() - started < ms) {
      if (check()) return;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error("Timed out waiting for the host watch.");
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-watch-")));
    git("init", "-q", "-b", "main");
    write("a.txt", "a\n");
    write("b.txt", "b\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    service = new VariationService({ repo, store, root: path.join(dir, ".cache"), architecture: () => model });
  });

  afterEach(() => {
    stop?.();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("brings outside file changes into the design line while the cockpit is open", async () => {
    stop = watchHost(repo, () => service.refresh(), 50);
    await settle();
    write("a.txt", "outside\n");
    await waitFor(() => git("show", `${service.line.current}:a.txt`) === "outside");
    expect(git("status", "--porcelain")).toContain("a.txt");
  });

  it("reports a conflict and leaves the design unchanged", async () => {
    const ws = path.join(dir, ".cache", "ws");
    repo.worktree(ws, service.line.current);
    fs.writeFileSync(path.join(ws, "b.txt"), "design\n");
    execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", "commit", "-qam", "design"], { cwd: ws });
    store.saveDesignLine({ ...service.line, current: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ws, encoding: "utf8" }).trim() });
    service.refresh();
    const current = service.line.current;
    stop = watchHost(repo, () => service.refresh(), 50);
    await settle();
    write("b.txt", "conflict\n");
    await waitFor(() => !!service.warning);
    expect(service.line.current).toBe(current);
    expect(service.warning).toMatch(/conflict/i);
  });
});
