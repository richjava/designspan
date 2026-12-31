import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Store } from "../src/core/state/store";
import { openDesignLine } from "../src/core/variations/design-line";
import { Repo } from "../src/git/repo";

describe("design line", () => {
  let dir: string;
  let repo: Repo;
  let store: Store;
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
  const write = (file: string, text: string) => fs.writeFileSync(path.join(dir, file), text);

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-git-")));
    git("init", "-q", "-b", "main");
    write("a.txt", "a\n");
    write("b.txt", "b\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
  });

  afterEach(() => {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("snapshots uncommitted work without touching the working tree", () => {
    write("a.txt", "edited\n");
    const before = git("status", "--porcelain");
    const { line } = openDesignLine(repo, store);
    expect(git("show", `${line.current}:a.txt`)).toBe("edited");
    expect(git("status", "--porcelain")).toBe(before);
    expect(git("rev-parse", "HEAD")).toBe(line.base);
    expect(repo.ref(`refs/cockpit/${line.id}/design`)).toBe(line.current);
    expect(openDesignLine(repo, store).line).toEqual(line);
  });

  it("merges outside changes into the design", () => {
    const { line } = openDesignLine(repo, store);
    const ws = path.join(dir, ".git", "ws");
    repo.worktree(ws, line.current);
    fs.writeFileSync(path.join(ws, "b.txt"), "design\n");
    execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", "commit", "-qam", "design"], { cwd: ws });
    const design = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ws, encoding: "utf8" }).trim();
    store.saveDesignLine({ ...line, current: design });

    write("a.txt", "outside\n");
    const next = openDesignLine(repo, store).line;
    expect(git("show", `${next.current}:a.txt`)).toBe("outside");
    expect(git("show", `${next.current}:b.txt`)).toBe("design");

    write("b.txt", "conflict\n");
    const conflicted = openDesignLine(repo, store);
    expect(conflicted.warning).toBeTruthy();
    expect(conflicted.line.current).toBe(next.current);
  });

  it("explains a detached HEAD", () => {
    git("checkout", "-q", "--detach");
    expect(() => openDesignLine(repo, store)).toThrow(/not on a branch/);
  });
});
