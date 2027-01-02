import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { Store } from "../src/core/state/store";
import { fallbackDesignSystemView } from "../src/core/design-system-types";
import { DESIGN, isDesignSystemFile, letterFor, VariationService } from "../src/core/variations/service";
import { Repo } from "../src/git/repo";

const def = (file: string) => ({ id: `${file}#X`, exportName: "X", source: { file, line: 1 }, needsProps: false });
const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "app", parentId: null, children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "app", children: ["icon"], definition: def("card.tsx") },
    icon: { id: "icon", type: "component", name: "Icon", parentId: "card", children: [], definition: def("icon.tsx") },
  },
};

describe("variations", () => {
  let tmp: string, dir: string, root: string;
  let repo: Repo, store: Store, service: VariationService;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  const write = (base: string, file: string, text: string) => fs.writeFileSync(path.join(base, file), text);
  const read = (file: string) => fs.readFileSync(path.join(dir, file), "utf8");
  const show = (commit: string, file: string) => git("show", `${commit}:${file}`);
  const start = () => new VariationService({ repo, store, root, architecture: () => model });
  const edit = (target: string, file: string, text: string, summary = `Edit ${file}`) => {
    write(service.openEdit(target, target === DESIGN ? (file === "icon.tsx" ? "icon" : "card") : "card"), file, text);
    return service.finishEdit(target, summary, "req-1");
  };
  const explore = (...names: string[]) => {
    const { variations } = service.createExploration("card", "Cleaner", names.map((name) => ({ name })));
    for (const v of variations) edit(v.id, "card.tsx", `${v.name}\n`);
    return variations.map((v) => v.id);
  };

  it("rejects an exploration of the whole application", () => {
    expect(() => service.createExploration("app", "Three versions", [{ name: "One" }])).toThrow("An exploration needs a page, layout or component.");
    expect(service.open()).toEqual([]);
  });

  it("records the state an exploration and its variations were created for", () => {
    const created = service.createExploration("card", "Hover treatments", [{ name: "Quiet" }], "hover");
    expect(created.exploration.state).toBe("hover");
    expect(created.variations[0]!.state).toBe("hover");
    expect(service.variation(created.variations[0]!.id).state).toBe("hover");
    edit(created.variations[0]!.id, "card.tsx", "Quiet\n");
    const copy = service.duplicate(created.variations[0]!.id);
    expect(copy.state).toBe("hover");
    const plain = service.createExploration("card", "Cleaner", [{ name: "Plain" }]);
    expect(plain.exploration.state).toBe("default");
    expect(plain.variations[0]!.state).toBe("default");
    service = start();
    expect(service.variation(created.variations[0]!.id).state).toBe("hover");
  });

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-var-")));
    dir = path.join(tmp, "repo");
    root = path.join(tmp, "cache");
    fs.mkdirSync(dir);
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Dev");
    git("config", "user.email", "dev@example.com");
    git("config", "commit.gpgsign", "false");
    write(dir, "card.tsx", "card\n");
    write(dir, "icon.tsx", "icon\n");
    write(dir, "other.tsx", "1\n2\n3\n4\n5\n");
    write(dir, "globals.css", ":root { --accent: blue; }\n");
    fs.mkdirSync(path.join(dir, "components/ui"), { recursive: true });
    write(dir, "components/ui/button.tsx", "button\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    fs.mkdirSync(path.join(dir, "node_modules"));
    write(dir, "node_modules/x", "x");
    fs.appendFileSync(path.join(dir, ".git/info/exclude"), "node_modules/\n");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    service = start();
  });

  afterEach(() => {
    store.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("saves revisions and undoes and redoes them", () => {
    const base = service.line.current;
    const { commit, saved } = edit(DESIGN, "card.tsx", "new\n");
    expect(saved).toBe(true);
    expect(repo.changedFiles(base, commit)).toEqual(["card.tsx"]);
    expect(service.revisions().at(-1)!.requestId).toBe("req-1");
    expect(read("card.tsx")).toBe("card\n");
    expect(service.state().pending).toBe(1);

    service.undo();
    expect(service.line.current).toBe(base);
    expect(service.state().history.canUndo).toBe(false);
    service.redo();
    expect(service.line.current).toBe(commit);

    service.undo();
    edit(DESIGN, "icon.tsx", "i\n");
    expect(service.state().history.canRedo).toBe(false);
  });

  it("lists revisions and restores an older one as a new revision", () => {
    const first = edit(DESIGN, "card.tsx", "first\n", "First card").commit;
    const firstId = service.line.revisionId!;
    edit(DESIGN, "card.tsx", "second\n", "Second card");
    const history = service.revisionHistory(null);
    expect(history.revisions.map((revision) => revision.summary)).toEqual(["Second card", "First card", "Started"]);
    expect(history.revisions.find((revision) => revision.current)?.summary).toBe("Second card");

    service.undo();
    edit(DESIGN, "icon.tsx", "later\n", "Later icon");
    const branched = service.revisionHistory("card");
    expect(branched.revisions.some((revision) => revision.summary === "Second card" && revision.abandoned)).toBe(true);

    expect(service.restoreRevision(null, firstId)).toBe("First card");
    expect(show(service.line.current, "card.tsx")).toBe("first");
    expect(show(service.line.current, "icon.tsx")).toBe("icon");
    expect(service.revisions().at(-1)!.summary).toBe("Restored: First card");
    expect(service.line.revisionId).not.toBe(firstId);
    expect(service.line.current).toBe(first);
    service.undo();
    expect(show(service.line.current, "icon.tsx")).toBe("later");
  });

  it("scopes node history to that node and its descendants", () => {
    edit(DESIGN, "card.tsx", "first\n", "First card");
    edit(DESIGN, "icon.tsx", "later\n", "Later icon");
    const card = service.revisionHistory("card");
    expect(card.revisions.map((revision) => revision.summary)).toEqual(["Later icon", "First card"]);
    expect(card.revisions.find((revision) => revision.current)?.summary).toBe("Later icon");
    expect(service.revisionHistory("icon").revisions.map((revision) => revision.summary)).toEqual(["Later icon"]);
    expect(service.revisionHistory("app").revisions.map((revision) => revision.summary)).toEqual(["Later icon", "First card"]);
    expect(service.revisionHistory(null).revisions.map((revision) => revision.summary)).toEqual(["Later icon", "First card", "Started"]);
  });

  it("restores the selected node and its descendants, and leaves other files unchanged", () => {
    const first = edit(DESIGN, "card.tsx", "first\n", "First card").commit;
    const firstId = service.line.revisionId!;
    edit(DESIGN, "card.tsx", "second\n", "Second card");
    edit(DESIGN, "icon.tsx", "later\n", "Later icon");
    write(service.openEdit(DESIGN), "other.tsx", "changed\n");
    service.finishEdit(DESIGN, "Other file");
    expect(service.restoreRevision("card", firstId)).toBe("First card");
    expect(show(service.line.current, "card.tsx")).toBe("first");
    expect(show(service.line.current, "icon.tsx")).toBe("icon");
    expect(show(service.line.current, "other.tsx")).toBe("changed");
    expect(service.revisions().at(-1)!.summary).toBe("Restored: First card");
    expect(service.revisions().at(-1)!.nodeId).toBe("card");
    expect(service.line.current).not.toBe(first);
    service.undo();
    expect(show(service.line.current, "card.tsx")).toBe("second");
    expect(show(service.line.current, "icon.tsx")).toBe("later");
    expect(show(service.line.current, "other.tsx")).toBe("changed");
  });

  it("matches untagged revisions to nodes by the files they changed", () => {
    write(service.openEdit(DESIGN), "card.tsx", "untagged card\n");
    service.finishEdit(DESIGN, "Untagged card");
    expect(service.revisions().at(-1)!.nodeId).toBeNull();
    expect(service.revisionHistory("card").revisions.map((revision) => revision.summary)).toEqual(["Untagged card"]);
    expect(service.revisionHistory("icon").revisions).toEqual([]);
    write(service.openEdit(DESIGN), "globals.css", ":root { --accent: red; }\n");
    service.finishEdit(DESIGN, "Untagged styles");
    expect(service.revisionHistory("card").revisions.map((revision) => revision.summary)).toEqual(["Untagged card"]);
    expect(service.revisionHistory(null).revisions.map((revision) => revision.summary)).toEqual(["Untagged styles", "Untagged card", "Started"]);
  });

  it("scopes history to a design-system container and its descendants", () => {
    const view = fallbackDesignSystemView();
    view.roots[0]!.children.find((child) => child.id === "ds:foundations/color")!.files = ["globals.css"];
    view.roots[1]!.children = [{
      id: "ds:library/header",
      path: "library/header",
      label: "Header",
      kind: "component",
      files: ["header.tsx"],
      tokens: [],
      icons: [],
      children: [],
      source: "header.tsx",
      exportName: "Header",
      empty: false,
    }];
    view.roots[1]!.empty = false;
    service = new VariationService({ repo, store, root, architecture: () => model, designSystem: () => view });
    write(service.openEdit(DESIGN, "ds:foundations/color"), "globals.css", ":root { --accent: red; }\n");
    service.finishEdit(DESIGN, "Colour tokens");
    const colourId = service.line.revisionId!;
    write(service.openEdit(DESIGN, "ds:foundations/color"), "globals.css", ":root { --accent: green; }\n");
    service.finishEdit(DESIGN, "Later colour");
    write(service.openEdit(DESIGN, "card"), "card.tsx", "first\n");
    service.finishEdit(DESIGN, "First card");
    write(service.openEdit(DESIGN, "ds:library/header"), "header.tsx", "header\n");
    service.finishEdit(DESIGN, "Header specimen");
    expect(service.revisionHistory("ds:foundations/color").revisions.map((revision) => revision.summary)).toEqual(["Later colour", "Colour tokens"]);
    expect(service.revisionHistory("ds:foundations").revisions.map((revision) => revision.summary)).toEqual(["Later colour", "Colour tokens"]);
    expect(service.revisionHistory("ds:library/header").revisions.map((revision) => revision.summary)).toEqual(["Header specimen"]);
    expect(service.revisionHistory("card").revisions.map((revision) => revision.summary)).toEqual(["First card"]);
    expect(service.revisionHistory("ds:").revisions.map((revision) => revision.summary)).toEqual(["Header specimen", "First card", "Later colour", "Colour tokens", "Started"]);
    expect(service.restoreRevision("ds:foundations/color", colourId)).toBe("Colour tokens");
    expect(show(service.line.current, "globals.css")).toBe(":root { --accent: red; }");
    expect(show(service.line.current, "card.tsx")).toBe("first");
    expect(show(service.line.current, "header.tsx")).toBe("header");
  });

  it("restores only icon files when icon is selected", () => {
    edit(DESIGN, "icon.tsx", "first\n", "First icon");
    const firstIcon = service.line.revisionId!;
    edit(DESIGN, "icon.tsx", "later\n", "Later icon");
    edit(DESIGN, "card.tsx", "second\n", "Second card");
    expect(service.restoreRevision("icon", firstIcon)).toBe("First icon");
    expect(show(service.line.current, "icon.tsx")).toBe("first");
    expect(show(service.line.current, "card.tsx")).toBe("second");
  });

  it("archives a ready variation, keeps it after restart, and restores it", () => {
    const [a, b] = explore("Compact", "Wide");
    service.archive(a!);
    expect(service.variation(a!).status).toBe("archived");
    expect(service.open().map((v) => v.id)).toEqual([b]);
    const history = service.revisionHistory("card", ["card"]);
    expect(history.archived.map((variation) => variation.name)).toEqual(["Compact"]);
    expect(service.revisionHistory("icon", ["icon"]).archived).toEqual([]);
    expect(() => service.archive(a!)).toThrow(/ready/);
    expect(() => service.openEdit(a!)).toThrow(/archived/);

    service = start();
    expect(service.variation(a!).status).toBe("archived");
    expect(service.variation(a!).cleaned).toBe(false);
    expect(repo.ref(`refs/cockpit/${service.line.id}/variations/${a}`)).toBe(service.variation(a!).current);

    service.restore(a!);
    expect(service.variation(a!).status).toBe("candidate");
    expect(service.revisionHistory("card", ["card"]).archived).toEqual([]);
    service.archive(a!);
    service.discard(a!);
    expect(service.variation(a!).status).toBe("discarded");
    expect(service.decisions("card")).toEqual([]);
  });

  it("records an archived exploration without cleaning the archived workspace", () => {
    const [a] = explore("Compact");
    service.archive(a!);
    expect(service.decisions("card")[0]!.outcome).toBe("Archived");
    service = start();
    expect(service.variation(a!).cleaned).toBe(false);
    expect(service.decisions("card")[0]!.outcome).toBe("Archived");
  });

  it("lists discarded variations of the selected node in history until they are restored", () => {
    const [a, b] = explore("Compact", "Wide");
    service.discard(a!);
    const history = service.revisionHistory("card", ["card"]);
    expect(history.discarded.map((variation) => variation.name)).toEqual(["Compact"]);
    expect(service.revisionHistory("icon", ["icon"]).discarded).toEqual([]);
    service.restore(a!);
    expect(service.variation(a!).status).toBe("candidate");
    expect(service.revisionHistory("card", ["card"]).discarded).toEqual([]);
    expect(service.variation(b!).status).toBe("candidate");
  });

  it("skips empty edits and allows one edit at a time", () => {
    service.openEdit(DESIGN);
    expect(() => service.openEdit(DESIGN)).toThrow(/already in progress/);
    expect(service.finishEdit(DESIGN, "Nothing").saved).toBe(false);
    write(service.openEdit(DESIGN), "card.tsx", "x\n");
    service.abandonEdit(DESIGN);
    expect(service.state().pending).toBe(0);
  });

  it("keeps variations isolated and reports out-of-scope changes", () => {
    const [a, b] = explore("Compact", "Wide");
    expect(service.variation(a!).status).toBe("candidate");
    expect(show(service.variation(a!).current, "card.tsx")).toBe("Compact");
    expect(show(service.variation(b!).current, "card.tsx")).toBe("Wide");
    expect(show(service.line.current, "card.tsx")).toBe("card");
    expect(edit(a!, "icon.tsx", "i\n").outOfScope).toEqual([]);
    expect(edit(a!, "other.tsx", "o\n").outOfScope).toEqual(["other.tsx"]);
    expect(service.variation(a!).outOfScope).toEqual(["other.tsx"]);
    service.undo(a!);
    expect(service.variation(a!).outOfScope).toEqual([]);
  });

  it("flags variations that change the design system", () => {
    expect(["globals.css", "app/globals.css", "theme.ts", "tokens.ts", "tailwind.config.ts", "components/ui/button.tsx", "src/components/ui/input.tsx", "design-system/tokens.css", "postcss.config.mjs", "components.json"].every(isDesignSystemFile)).toBe(true);
    expect(["card.tsx", "components/header.tsx", "app/page.tsx"].some(isDesignSystemFile)).toBe(false);
    const [a, b] = explore("Compact", "Wide");
    expect(edit(a!, "card.tsx", "compact\n").designSystem).toEqual([]);
    expect(service.variation(a!).designSystem).toEqual([]);
    expect(edit(a!, "globals.css", ":root { --accent: red; }\n").designSystem).toEqual(["globals.css"]);
    expect(service.variation(a!).designSystem).toEqual(["globals.css"]);
    expect(service.state().variations.find((v) => v.id === a)!.designSystem).toEqual(["globals.css"]);
    expect(edit(a!, "components/ui/button.tsx", "bold\n").designSystem).toEqual(["components/ui/button.tsx", "globals.css"]);
    expect(service.variation(a!).designSystem).toEqual(["components/ui/button.tsx", "globals.css"]);
    const copy = service.duplicate(a!);
    expect(copy.designSystem).toEqual(["components/ui/button.tsx", "globals.css"]);
    service.undo(a!);
    expect(service.variation(a!).designSystem).toEqual(["globals.css"]);
    service.undo(a!);
    expect(service.variation(a!).designSystem).toEqual([]);
    expect(service.variation(b!).designSystem).toEqual([]);
    store.close();
    store = new Store(path.join(repo.gitDir, "cockpit"));
    service = start();
    expect(service.variation(copy.id).designSystem).toEqual(["components/ui/button.tsx", "globals.css"]);
  });

  it("chooses a variation and undoes the choice in one step", () => {
    const [a, b, c] = explore("Compact", "Wide", "Tall");
    edit(DESIGN, "other.tsx", "later\n");
    const before = service.line.current;
    service.choose(b!);
    expect(show(service.line.current, "card.tsx")).toBe("Wide");
    expect(show(service.line.current, "other.tsx")).toBe("later");
    expect([a, b, c].map((v) => service.variation(v!).status)).toEqual(["discarded", "integrated", "discarded"]);
    expect(store.decisions(b!)).toEqual(["selected", "integrated"]);

    service.undo();
    expect(service.line.current).toBe(before);
    expect(service.open().map((v) => v.id)).toEqual([a, b, c]);
    service.redo();
    expect(service.open()).toEqual([]);

    service = start();
    service.undo();
    expect(service.open().map((v) => v.id)).toEqual([a, b, c]);
    service.redo();
    service.apply();
    service = start();
    expect(service.variation(a!).cleaned).toBe(true);
  });

  it("keeps a decision record after variation workspaces are cleaned up", () => {
    const [a, b] = explore("Compact", "Wide");
    const explorationId = service.variation(a!).explorationId;
    service.recordReport(a!, "Compact cards.");
    service.recordReport(b!, "Wide cards.");
    const baseline = service.variation(b!).baseline;
    service.choose(b!);
    const record = service.decisions("card")[0]!;
    expect(record.brief).toBe("Cleaner");
    expect(record.baseline).toBe(baseline);
    expect(record.outcome).toBe("Chose B: Wide");
    expect(record.variations.map((v) => v.report)).toEqual(["Compact cards.", "Wide cards."]);
    service.saveCapture(explorationId, b!, "aaaaaaaaaaaaaaaa.png");

    service.undo();
    expect(service.decisions("card")).toEqual([]);
    service.redo();
    expect(service.decisions("card")[0]!.outcome).toBe("Chose B: Wide");

    service.apply();
    service = start();
    expect(service.variation(a!).cleaned).toBe(true);
    expect(service.variation(b!).cleaned).toBe(true);
    const kept = service.decisions("card")[0]!;
    expect(kept.brief).toBe("Cleaner");
    expect(kept.baseline).toBe(baseline);
    expect(kept.outcome).toBe("Chose B: Wide");
    expect(kept.variations.find((v) => v.id === b!)?.report).toBe("Wide cards.");
    expect(kept.variations.find((v) => v.id === b!)?.capture).toBe("aaaaaaaaaaaaaaaa.png");
  });

  it("leaves the design alone when a choice conflicts", () => {
    const [a] = explore("Compact");
    edit(DESIGN, "card.tsx", "different\n");
    const before = service.line.current;
    expect(() => service.choose(a!)).toThrow(/conflicts/);
    expect(service.line.current).toBe(before);
    expect(service.variation(a!).status).toBe("candidate");
  });

  it("duplicates, discards, restores and cleans up", () => {
    const [a] = explore("Compact");
    const copy = service.duplicate(a!);
    expect(copy.parentId).toBe(a);
    expect(copy.letter).toBe("B");
    expect(copy.current).toBe(service.variation(a!).current);
    service.discard(copy.id);
    service.restore(copy.id);
    service.discard(copy.id);
    expect(() => service.discard(copy.id)).toThrow(/cannot become/);

    service = start();
    expect(service.variation(copy.id).cleaned).toBe(true);
    expect(repo.ref(`refs/cockpit/${service.line.id}/variations/${copy.id}`)).toBeNull();
    expect(service.open().map((v) => v.id)).toEqual([a]);
    expect(letterFor(27)).toBe("AB");
  });

  it("marks interrupted variations failed on restart", () => {
    const { variations } = service.createExploration("card", "x", [{ name: "One" }]);
    service = start();
    expect(service.variation(variations[0]!.id).status).toBe("failed");
    service.discard(variations[0]!.id);
    service.restore(variations[0]!.id);
    expect(service.variation(variations[0]!.id)).toMatchObject({ status: "failed", reason: expect.stringContaining("interrupted") });
    service.retry(variations[0]!.id);
    edit(variations[0]!.id, "card.tsx", "one\n");
    expect(service.variation(variations[0]!.id).status).toBe("candidate");
  });

  it("applies only the design changes and keeps uncommitted work", () => {
    write(dir, "other.tsx", "X\n2\n3\n4\n5\n");
    write(dir, "new.txt", "n\n");
    service.refresh();
    const status = git("status", "--porcelain");
    edit(DESIGN, "card.tsx", "applied\n", "Tidy card");
    expect(service.apply()).toEqual({ status: "applied", branch: "main", changes: 1 });
    expect(git("log", "-1", "--format=%an %s")).toBe("Dev Design: Tidy card");
    expect(git("diff", "--name-only", "HEAD~1", "HEAD")).toBe("card.tsx");
    expect(git("status", "--porcelain")).toBe(status);
    expect(read("card.tsx")).toBe("applied\n");
    expect(service.state().pending).toBe(0);
    expect(service.apply().status).toBe("nothing");
    expect(fs.existsSync(path.join(dir, "node_modules/x"))).toBe(true);
  });

  it("asks before including overlapping uncommitted work", () => {
    write(dir, "card.tsx", "mine\n");
    service.refresh();
    edit(DESIGN, "card.tsx", "design\n");
    expect(service.apply()).toEqual({ status: "overlap", files: ["card.tsx"] });
    expect(service.apply({ includeUncommitted: true }).status).toBe("applied");
    expect(show("HEAD", "card.tsx")).toBe("design");
    expect(git("status", "--porcelain")).toBe("");
  });

  it("reconciles a moved branch and stops on conflicts", () => {
    edit(DESIGN, "card.tsx", "design\n");
    write(dir, "icon.tsx", "moved\n");
    git("commit", "-qam", "moved");
    expect(service.apply().status).toBe("applied");
    expect(show("HEAD", "icon.tsx")).toBe("moved");

    edit(DESIGN, "card.tsx", "again\n");
    write(dir, "card.tsx", "theirs\n");
    git("commit", "-qam", "theirs");
    const head = git("rev-parse", "HEAD");
    expect(service.apply()).toMatchObject({ status: "conflict", files: ["card.tsx"] });
    expect(git("rev-parse", "HEAD")).toBe(head);
  });

  it("runs hooks and applies nothing when one fails", () => {
    fs.mkdirSync(path.join(dir, ".husky"));
    fs.appendFileSync(path.join(dir, ".git/info/exclude"), ".husky/\n");
    git("config", "core.hooksPath", ".husky");
    const hook = path.join(dir, ".husky/pre-commit");
    fs.writeFileSync(hook, "#!/bin/sh\necho nope >&2\nexit 1\n", { mode: 0o755 });
    edit(DESIGN, "card.tsx", "design\n");
    const head = git("rev-parse", "HEAD");
    expect(service.apply()).toMatchObject({ status: "failed", message: expect.stringContaining("nope") });
    expect(git("rev-parse", "HEAD")).toBe(head);
    expect(read("card.tsx")).toBe("card\n");
  });

  it("asks which branch to use after switching", () => {
    edit(DESIGN, "card.tsx", "design\n");
    git("checkout", "-qb", "other");
    expect(service.apply()).toEqual({ status: "other-branch", original: "main", current: "other" });
    expect(service.apply({ target: "original" }).status).toBe("applied");
    expect(show("main", "card.tsx")).toBe("design");
    expect(read("card.tsx")).toBe("card\n");
  });
});
