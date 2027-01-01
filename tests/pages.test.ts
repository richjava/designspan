import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { discoverArchitecture } from "../src/core/architecture/discover";
import { detectFramework, missingAppMessage } from "../src/frameworks/detect";
import { nextjs } from "../src/frameworks/nextjs";
import { linkDirectory } from "../src/core/platform";
import { nextjsPages } from "../src/frameworks/nextjs-pages";

const appFixture = fs.realpathSync(path.resolve(import.meta.dirname, "../fixtures/nextjs-app"));
const pagesFixture = fs.realpathSync(path.resolve(import.meta.dirname, "../fixtures/nextjs-pages-app"));

describe("pages router", () => {
  let dir: string;

  beforeAll(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-pages-")));
    for (const name of fs.readdirSync(pagesFixture)) {
      if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
      fs.cpSync(path.join(pagesFixture, name), path.join(dir, name), { recursive: true });
    }
    linkDirectory(path.join(appFixture, "node_modules"), path.join(dir, "node_modules"));
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("detects a Pages Router project and keeps App Router projects on the App Router adapter", () => {
    expect(detectFramework(pagesFixture).adapter?.id).toBe("nextjs-pages");
    expect(detectFramework(appFixture).adapter?.id).toBe("nextjs");
    expect(nextjs.detect(pagesFixture).supported).toBe(false);
    expect(nextjsPages.detect(appFixture).supported).toBe(false);
  });

  it("tells the user to pass -C when a Next.js app is in a subdirectory", () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-missing-")));
    try {
      fs.mkdirSync(path.join(root, "frontend"));
      for (const name of fs.readdirSync(appFixture)) {
        if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
        fs.cpSync(path.join(appFixture, name), path.join(root, "frontend", name), { recursive: true });
      }
      const found = detectFramework(root);
      expect(found.adapter).toBeUndefined();
      if (found.adapter) throw new Error("Expected the repository root to be unsupported.");
      expect(missingAppMessage(root, found.detection.reason)).toContain("designspan -C frontend");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("discovers pages, the app layout and nested components", () => {
    const model = discoverArchitecture(dir, nextjsPages);
    const names = (id: string) => model.nodes[id]!.children.map((child) => model.nodes[child]!.name);
    expect(names("layout:/")).toEqual(["Sidebar"]);
    expect(names("page:/")).toEqual(["Header", "StatCard"]);
    expect(names("page:/settings")).toEqual(["Header"]);
    expect(model.nodes["page:/projects/[id]"]).toBeDefined();
    expect(model.nodes["page:/settings/Header"]!.definition!.source.file).toBe("components/header.tsx");
  });

  it("mounts component previews outside the discovered routes", () => {
    fs.mkdirSync(path.join(dir, ".cockpit/previews"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".cockpit/previews/Card.tsx"), "");
    const definition = { id: "components/stat-card.tsx#StatCard", exportName: "StatCard", source: { file: "components/stat-card.tsx", line: 1 }, needsProps: true };
    nextjsPages.mountPreviews(dir, [{ key: "abc", definition }, { key: "def", definition, harness: ".cockpit/previews/Card.tsx" }], "r1");
    expect(fs.readFileSync(path.join(dir, "pages/cockpit-preview/abc.tsx"), "utf8")).toContain('import { StatCard as Target } from "../../components/stat-card"');
    expect(fs.readFileSync(path.join(dir, "pages/cockpit-preview/def.tsx"), "utf8")).toContain('import Target from "../../.cockpit/previews/Card"');
    expect(fs.readFileSync(path.join(dir, "pages/cockpit-preview/abc.tsx"), "utf8")).toContain('width: "100%"');
    expect(fs.readFileSync(path.join(dir, "pages/api/cockpit-preview/revision.ts"), "utf8")).toContain('"r1"');
    expect(nextjsPages.previewPath("revision")).toBe("/api/cockpit-preview/revision");
    expect(nextjsPages.previewPath("abc")).toBe("/cockpit-preview/abc");
    expect(nextjsPages.routes(dir).map((route) => `${route.kind}:${route.route}`)).toEqual(["layout:/", "page:/", "page:/projects/[id]", "page:/settings"]);

    nextjsPages.mountPreviews(dir, [], "r2");
    expect(fs.readdirSync(path.join(dir, "pages/cockpit-preview")).sort()).toEqual(["chrome.tsx"]);
    expect(fs.readFileSync(path.join(dir, "pages/api/cockpit-preview/revision.ts"), "utf8")).toContain('"r2"');
  });
});
