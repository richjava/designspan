import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { RequestService } from "../src/core/requests/service";
import type { RequestHost } from "../src/core/requests/types";
import { Store } from "../src/core/state/store";
import { VariationService } from "../src/core/variations/service";
import { Repo } from "../src/git/repo";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "app", parentId: null, children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "app", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
  },
};

describe("external mode", () => {
  let tmp: string, dir: string, root: string;
  let repo: Repo, store: Store, variations: VariationService, requests: RequestService;

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-ext-")));
    dir = path.join(tmp, "repo");
    root = path.join(tmp, "cache");
    fs.mkdirSync(dir);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Dev");
    git("config", "user.email", "dev@example.com");
    git("config", "commit.gpgsign", "false");
    fs.writeFileSync(path.join(dir, "card.tsx"), "card\n");
    fs.writeFileSync(path.join(dir, "package.json"), "{}\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    variations = new VariationService({ repo, store, root, architecture: () => model });
    const host: RequestHost = {
      name: "app",
      framework: "nextjs",
      projectDir: dir,
      model: () => model,
      variations,
      designWorkspace: () => dir,
      workspaceRoot: () => root,
      previewState: () => undefined,
      renderPreview: async (id) => ({ nodeId: id, status: "ready", revision: "r" }),
      imagePath: () => null,
      reload: () => {},
      progress: () => {},
      ask: () => {},
      report: () => {},
      focus: () => {},
    };
    requests = new RequestService(host, store, () => variations.line.id, { id: "test", label: "Test", start: async () => { throw new Error("unused"); }, resume: async () => { throw new Error("unused"); } }, root);
  });

  afterEach(async () => {
    await requests.close();
    store.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("reads the current selection and creates variations", async () => {
    requests.setSelection("card");
    const context = (await requests.call("get_context", { message: "Show me two options" })) as { mode: string; scope: { id: string }; message: string };
    expect(context.mode).toBe("external");
    expect(context.scope.id).toBe("card");
    expect(context.message).toBe("Show me two options");
    expect(requests.state().external).toBe(true);
    expect(requests.state().progress).toMatch(/external agent/i);

    const created = (await requests.call("create_exploration", { nodeId: "card", brief: "Options", names: ["Compact", "Wide"] })) as { variations: { id: string }[] };
    expect(created.variations).toHaveLength(2);
    await requests.call("report_result", { summary: "Two options are ready.", scope: "card" });
    expect(requests.state().external).toBe(false);
    expect(variations.open("card")).toHaveLength(2);
  });

  it("refuses to choose unless the external request asked", async () => {
    const { variations: created } = variations.createExploration("card", "x", [{ name: "One" }]);
    const dirEdit = variations.openEdit(created[0]!.id);
    fs.writeFileSync(path.join(dirEdit, "card.tsx"), "one\n");
    variations.finishEdit(created[0]!.id, "One");
    await requests.call("get_context", { message: "Make it smaller" });
    await expect(requests.call("choose_variation", { id: created[0]!.id })).rejects.toThrow(/asked/);
    await requests.stop();
  });
});
