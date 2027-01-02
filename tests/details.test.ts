import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { developerDetails, openSourceFile, sourceFile } from "../src/core/details";
import { Store } from "../src/core/state/store";
import { VariationService } from "../src/core/variations/service";
import { Repo } from "../src/git/repo";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "app", parentId: null, children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "app", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 3 }, needsProps: false } },
  },
};

describe("developer details", () => {
  let tmp: string, dir: string, root: string, design: string;
  let repo: Repo, store: Store, variations: VariationService;

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-details-")));
    dir = path.join(tmp, "repo");
    root = path.join(tmp, "cache");
    design = path.join(root, "design");
    fs.mkdirSync(dir);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Dev");
    git("config", "user.email", "dev@example.com");
    git("config", "commit.gpgsign", "false");
    fs.writeFileSync(path.join(dir, "card.tsx"), "card\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    variations = new VariationService({ repo, store, root, architecture: () => model });
  });

  afterEach(() => {
    store.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("shows a variation's source, changes, branches and log", () => {
    const { variations: created } = variations.createExploration("card", "Options", [{ name: "Compact" }]);
    const id = created[0]!.id;
    fs.writeFileSync(path.join(variations.openEdit(id), "card.tsx"), "compact\n");
    variations.finishEdit(id, "Compact card");
    const details = developerDetails(repo, store, variations, model, `variation:${id}`);
    expect(details.source).toEqual({ file: "card.tsx", line: 3 });
    expect(details.canOpen).toBe(true);
    expect(details.files).toEqual(["card.tsx"]);
    expect(details.diff).toContain("compact");
    expect(details.branches).toEqual({ source: "main", current: "main" });
    expect(details.log.map((entry) => entry.summary)).toEqual(["Created", "Compact card"]);
    expect(details.log.map((entry) => entry.current)).toEqual([false, true]);
    expect(details.log.every((entry) => typeof entry.id === "number")).toBe(true);
    expect(details.refs.some((ref) => ref.name.includes(`/variations/${id}`))).toBe(true);
  });

  it("opens only a source file that belongs to the selected node", () => {
    expect(sourceFile(dir, design, model, variations, "card")).toEqual({ file: path.join(dir, "card.tsx"), line: 3 });
    expect(() => sourceFile(dir, design, model, variations, "app")).toThrow(/no source file/);
    const launch = vi.fn();
    openSourceFile(path.join(dir, "card.tsx"), 3, launch);
    expect(launch).toHaveBeenCalled();
    const [command, args] = launch.mock.calls[0]!;
    expect(["cursor", "code", "open"]).toContain(command);
    if (command === "open") expect(args).toEqual([path.join(dir, "card.tsx")]);
    else expect(args).toEqual(["-g", `${path.join(dir, "card.tsx")}:3`]);
  });
});
