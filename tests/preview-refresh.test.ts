import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { PreviewService } from "../src/core/previews/service";
import type { FrameworkAdapter } from "../src/frameworks/types";

const hash = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 16);
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  dirs.length = 0;
});

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
    "page:/": { id: "page:/", type: "page", name: "/", parentId: "app", children: ["page://Statistics"], route: "/", definition: { id: "app/page.tsx#Home", exportName: "default", source: { file: "app/page.tsx", line: 1 }, needsProps: false } },
    "page://Statistics": { id: "page://Statistics", type: "component", name: "Statistics", parentId: "page:/", children: [], definition: { id: "components/statistics.tsx#Statistics", exportName: "Statistics", source: { file: "components/statistics.tsx", line: 1 }, needsProps: false } },
  },
};

function cacheKey(revision: string, subject: string) {
  return hash(`${revision}|${subject}|isolated|1280x800|capture-5`);
}

function writeCapture(cacheDir: string, revision: string, nodeId: string, subject: string) {
  const key = cacheKey(revision, subject);
  fs.writeFileSync(path.join(cacheDir, `${key}.png`), "png");
  fs.writeFileSync(path.join(cacheDir, `${key}.json`), JSON.stringify({ nodeId, context: "isolated", viewport: { width: 1280, height: 800 }, status: "ready", fidelity: "route", image: `${key}.png`, revision }));
  return `${key}.png`;
}

test("an unchanged design keeps existing captures when the revision moves", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-preview-"));
  dirs.push(root);
  const cacheDir = path.join(root, "captures");
  const workspace = path.join(root, "app");
  fs.mkdirSync(cacheDir);
  fs.mkdirSync(workspace);
  let starts = 0;
  const adapter: FrameworkAdapter = {
    id: "fake",
    detect: () => ({ supported: true, version: "0" }),
    routes: () => [],
    startDev: async () => {
      starts++;
      throw new Error("should not recapture");
    },
    mountPreviews: () => {},
    previewPath: (key) => `/${key}`,
    captureStyles: "",
    generatedFiles: [],
  };
  const home = writeCapture(cacheDir, "old", "page:/", "page:/");
  const statistics = writeCapture(cacheDir, "old", "page://Statistics", "components/statistics.tsx#Statistics");
  const previews = new PreviewService({ adapter, workspace, cacheDir, onChange: () => {} });
  previews.load(model, "old");
  previews.request(["page:/", "page://Statistics"]);
  expect(previews.all().every((preview) => preview.status === "ready")).toBe(true);

  previews.load(model, "applied", {}, new Set());
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(starts).toBe(0);
  expect(previews.all()).toEqual(expect.arrayContaining([
    expect.objectContaining({ nodeId: "page:/", status: "ready", image: home, revision: "applied" }),
    expect.objectContaining({ nodeId: "page://Statistics", status: "ready", image: statistics, revision: "applied" }),
  ]));

  previews.load(model, "chosen", {}, new Set(["page:/"]));
  const next = Object.fromEntries(previews.all().map((preview) => [preview.nodeId, preview]));
  expect(next["page://Statistics"]).toEqual(expect.objectContaining({ status: "ready", image: statistics, revision: "chosen" }));
  expect(next["page:/"]).toEqual(expect.objectContaining({ status: "pending", image: home, revision: "chosen" }));
  await previews.close();
});

test("retargeting an unchanged revision keeps captures until a preview is rendered", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-preview-"));
  dirs.push(root);
  const cacheDir = path.join(root, "captures");
  const workspace = path.join(root, "app");
  fs.mkdirSync(cacheDir);
  fs.mkdirSync(workspace);
  let mounts = 0;
  const adapter: FrameworkAdapter = {
    id: "fake",
    detect: () => ({ supported: true, version: "0" }),
    routes: () => [],
    startDev: async () => {
      throw new Error("should not recapture");
    },
    mountPreviews: () => {
      mounts++;
    },
    previewPath: (key) => `/${key}`,
    captureStyles: "",
    generatedFiles: [],
  };
  const home = writeCapture(cacheDir, "old", "page:/", "page:/");
  const previews = new PreviewService({ adapter, workspace, cacheDir, onChange: () => {} });
  previews.load(model, "old");
  previews.request(["page:/"]);
  expect(mounts).toBe(1);
  previews.retargetRevision("applied");
  expect(mounts).toBe(1);
  expect(previews.all()).toEqual(expect.arrayContaining([
    expect.objectContaining({ nodeId: "page:/", status: "ready", image: home, revision: "applied" }),
  ]));
  previews.request(["page:/"]);
  expect(mounts).toBe(2);
  await previews.close();
});

test("the hidden canvas keeps a stale capture until that view is shown", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-preview-"));
  dirs.push(root);
  const cacheDir = path.join(root, "captures");
  const workspace = path.join(root, "app");
  fs.mkdirSync(cacheDir);
  fs.mkdirSync(workspace);
  const adapter: FrameworkAdapter = {
    id: "fake",
    detect: () => ({ supported: true, version: "0" }),
    routes: () => [],
    startDev: async () => {
      throw new Error("deferred");
    },
    mountPreviews: () => {},
    previewPath: (key) => `/${key}`,
    captureStyles: "",
    generatedFiles: [],
  };
  const home = writeCapture(cacheDir, "old", "page:/", "page:/");
  writeCapture(cacheDir, "old", "page://Statistics", "components/statistics.tsx#Statistics");
  const previews = new PreviewService({ adapter, workspace, cacheDir, onChange: () => {} });
  previews.load(model, "old");
  previews.request(["page:/", "page://Statistics"]);
  previews.load(model, "next", {}, "all", (id) => !id.startsWith("ds:"));
  expect(previews.all()).toEqual(expect.arrayContaining([
    expect.objectContaining({ nodeId: "page:/", status: "ready", image: home, revision: "next", stale: true }),
  ]));
  previews.flush("app");
  expect(previews.all().find((preview) => preview.nodeId === "page:/")).toEqual(expect.objectContaining({ status: "pending", image: home, revision: "next" }));
  await previews.close();
});
