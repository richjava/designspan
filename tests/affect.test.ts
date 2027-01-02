import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { previewRefresh } from "../src/core/previews/affect";

const header = { id: "components/header.tsx#Header", exportName: "Header", source: { file: "components/header.tsx", line: 1 }, needsProps: false };
const stats = { id: "components/statistics.tsx#Statistics", exportName: "Statistics", source: { file: "components/statistics.tsx", line: 1 }, needsProps: false };
const form = { id: "components/settings-form.tsx#SettingsForm", exportName: "SettingsForm", source: { file: "components/settings-form.tsx", line: 1 }, needsProps: false };

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "demo", parentId: null, children: ["layout:/", "page:/", "page:/settings"] },
    "layout:/": { id: "layout:/", type: "layout", name: "Root layout", parentId: "app", children: ["layout://Header"], route: "/", definition: { id: "app/layout.tsx#Layout", exportName: "default", source: { file: "app/layout.tsx", line: 1 }, needsProps: false } },
    "layout://Header": { id: "layout://Header", type: "component", name: "Header", parentId: "layout:/", children: [], definition: header },
    "page:/": { id: "page:/", type: "page", name: "/", parentId: "app", children: ["page://Statistics"], route: "/", definition: { id: "app/page.tsx#Home", exportName: "default", source: { file: "app/page.tsx", line: 1 }, needsProps: false } },
    "page://Statistics": { id: "page://Statistics", type: "component", name: "Statistics", parentId: "page:/", children: [], definition: stats },
    "page:/settings": { id: "page:/settings", type: "page", name: "/settings", parentId: "app", children: ["page:/settings/Header", "page:/settings/SettingsForm"], route: "/settings", definition: { id: "app/settings/page.tsx#Settings", exportName: "default", source: { file: "app/settings/page.tsx", line: 1 }, needsProps: false } },
    "page:/settings/Header": { id: "page:/settings/Header", type: "component", name: "Header", parentId: "page:/settings", children: [], definition: header },
    "page:/settings/SettingsForm": { id: "page:/settings/SettingsForm", type: "component", name: "SettingsForm", parentId: "page:/settings", children: [], definition: form },
  },
};

test("a shared component change refreshes its usages, parents and pages that include them", () => {
  const affected = previewRefresh(["components/header.tsx"], "", model, model);
  expect(affected).not.toBe("all");
  const ids = affected as Set<string>;
  expect([...ids].sort()).toEqual([
    "app",
    "layout:/",
    "layout://Header",
    "page:/",
    "page:/settings",
    "page:/settings/Header",
  ].sort());
  expect(ids.has("page://Statistics")).toBe(false);
  expect(ids.has("page:/settings/SettingsForm")).toBe(false);
});

test("a page component change leaves other pages alone", () => {
  const affected = previewRefresh(["components/statistics.tsx"], "", model, model) as Set<string>;
  expect(affected.has("page://Statistics")).toBe(true);
  expect(affected.has("page:/")).toBe(true);
  expect(affected.has("page:/settings")).toBe(false);
  expect(affected.has("page:/settings/SettingsForm")).toBe(false);
  expect(affected.has("layout://Header")).toBe(false);
});

test("a layout change refreshes pages that use the layout", () => {
  const affected = previewRefresh(["app/layout.tsx"], "", model, model) as Set<string>;
  expect(affected.has("layout:/")).toBe(true);
  expect(affected.has("page:/")).toBe(true);
  expect(affected.has("page:/settings")).toBe(true);
  expect(affected.has("page://Statistics")).toBe(false);
});

test("global styles and unmatched helpers refresh every preview", () => {
  expect(previewRefresh(["app/globals.css"], "", model, model)).toBe("all");
  expect(previewRefresh(["lib/data.ts"], "", model, model)).toBe("all");
  expect(previewRefresh(["apps/web/components/header.tsx"], "apps/web", model, model)).not.toBe("all");
  expect(previewRefresh(["packages/ui/button.tsx"], "apps/web", model, model)).toBe("all");
});

test("ignored cockpit files and an empty diff refresh nothing", () => {
  expect([...(previewRefresh([], "", model, model) as Set<string>)]).toEqual([]);
  expect([...(previewRefresh([".cockpit/architecture.json"], "", model, model) as Set<string>)]).toEqual([]);
});

test("a CSS module change refreshes the matching component", () => {
  const affected = previewRefresh(["components/header.module.css"], "", model, model) as Set<string>;
  expect(affected.has("layout://Header")).toBe(true);
  expect(affected.has("page://Statistics")).toBe(false);
});

test("a helper change follows importers when the workspace is known", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-affect-"));
  fs.mkdirSync(path.join(root, "lib"));
  fs.mkdirSync(path.join(root, "components"));
  fs.writeFileSync(path.join(root, "lib/data.ts"), "export const n = 1;\n");
  fs.writeFileSync(path.join(root, "components/statistics.tsx"), "import { n } from '../lib/data';\nexport function Statistics() { return n; }\n");
  const affected = previewRefresh(["lib/data.ts"], "", model, model, root) as Set<string>;
  fs.rmSync(root, { recursive: true, force: true });
  expect(affected).not.toBe("all");
  expect(affected.has("page://Statistics")).toBe(true);
  expect(affected.has("page:/")).toBe(true);
  expect(affected.has("layout://Header")).toBe(false);
});

test("a preview harness change refreshes that component", () => {
  const affected = previewRefresh([".cockpit/previews/Header.tsx"], "", model, model) as Set<string>;
  expect(affected.has("layout://Header")).toBe(true);
  expect(affected.has("page:/settings/Header")).toBe(true);
  expect(affected.has("page://Statistics")).toBe(false);
});
