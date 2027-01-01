import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ArchitectureModel, ArchitectureNode, NodeType } from "../src/core/architecture/types";
import { harnessFor } from "../src/core/previews/service";
import { nextjs } from "../src/frameworks/nextjs";
import type { VariationView } from "../src/core/variations/types";
import { ancestors, CARD_HEIGHT, defaultExpanded, layoutTree, neighbour, VARIATION_HEIGHT, variationCounts } from "../src/ui/components/canvas/layout";

function model(): ArchitectureModel {
  const nodes: Record<string, ArchitectureNode> = {};
  const add = (id: string, type: NodeType, parentId: string | null) => {
    nodes[id] = { id, type, name: id, parentId, children: [] };
    if (parentId) nodes[parentId]!.children.push(id);
  };
  add("app", "application", null);
  add("p1", "page", "app");
  add("c1", "component", "p1");
  add("c2", "component", "p1");
  add("c3", "component", "c1");
  add("p2", "page", "app");
  return { rootId: "app", nodes, warnings: [] };
}

describe("canvas layout", () => {
  const m = model();

  it("lays the tree out left to right without overlaps", () => {
    const placed = layoutTree(m, defaultExpanded(m));
    const at = Object.fromEntries(placed.map((p) => [p.id, p]));
    expect(at.c3).toBeUndefined();
    expect(at.p1!.x).toBeGreaterThan(at.app!.x);
    expect(at.c1!.x).toBeGreaterThan(at.p1!.x);
    expect(at.c2!.y - at.c1!.y).toBeGreaterThanOrEqual(CARD_HEIGHT);
    expect(at.p1!.y).toBe((at.c1!.y + at.c2!.y) / 2);
  });

  it("branches variations below their node", () => {
    const v = (id: string, nodeId: string, parentId: string | null = null): VariationView => ({ id, nodeId, letter: id, name: id, brief: "", parentId, status: "candidate", outOfScope: [], designSystem: [], revision: "r", history: { canUndo: false, canRedo: false }, state: "default" });
    const list = [v("a", "c1"), v("b", "c1"), v("c", "c1", "a"), v("d", "p1")];
    const placed = layoutTree(m, defaultExpanded(m), list);
    const at = Object.fromEntries(placed.map((p) => [p.id, p]));
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => at[`variation:${id}`]!);
    expect(a!.parentId).toBe("c1");
    expect(c!.parentId).toBe("variation:a");
    expect(a!.y).toBeLessThan(c!.y);
    expect(c!.y).toBeLessThan(b!.y);
    expect(at.c2!.y).toBeGreaterThanOrEqual(b!.y + VARIATION_HEIGHT);
    expect(at.p2!.y).toBeGreaterThanOrEqual(d!.y + VARIATION_HEIGHT);
    expect(variationCounts(m, list).inside.p1).toBe(3);
  });

  it("moves between parents, children and siblings", () => {
    expect(ancestors(m, "c3")).toEqual(["c1", "p1", "app"]);
    expect(neighbour(m, null, "ArrowDown")).toBe("p1");
    expect(neighbour(m, "p1", "ArrowRight")).toBe("c1");
    expect(neighbour(m, "c1", "ArrowDown")).toBe("c2");
    expect(neighbour(m, "c2", "ArrowLeft")).toBe("p1");
    expect(neighbour(m, "p1", "ArrowLeft")).toBeNull();
  });
});

it("mounts component previews outside the discovered routes", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-mount-"));
  fs.mkdirSync(path.join(dir, "app"));
  fs.mkdirSync(path.join(dir, ".cockpit/previews"), { recursive: true });
  fs.writeFileSync(path.join(dir, "app/page.tsx"), "");
  fs.writeFileSync(path.join(dir, ".cockpit/previews/Card.tsx"), "");
  const definition = { id: "components/card.tsx#Card", exportName: "Card", source: { file: "components/card.tsx", line: 1 }, needsProps: true };
  const node: ArchitectureNode = { id: "x", type: "component", name: "Card", parentId: null, children: [], definition };
  const harness = harnessFor(dir, node);
  expect(harness).toBe(".cockpit/previews/Card.tsx");

  nextjs.mountPreviews(dir, [{ key: "abc", definition }, { key: "def", definition, harness }], "r1");
  expect(fs.readFileSync(path.join(dir, "app/cockpit-preview/abc/page.tsx"), "utf8")).toContain('import { Card as Target } from "../../../components/card"');
  expect(fs.readFileSync(path.join(dir, "app/cockpit-preview/def/page.tsx"), "utf8")).toContain('import Target from "../../../.cockpit/previews/Card"');
  expect(fs.readFileSync(path.join(dir, "app/cockpit-preview/abc/page.tsx"), "utf8")).toContain("HideChrome");
  expect(fs.readFileSync(path.join(dir, "app/cockpit-preview/abc/page.tsx"), "utf8")).toContain('width: "100%"');
  expect(nextjs.routes(dir).map((r) => r.route)).toEqual(["/"]);

  nextjs.mountPreviews(dir, [], "r2");
  expect(fs.readdirSync(path.join(dir, "app/cockpit-preview")).sort()).toEqual(["chrome.tsx", "revision"]);
  fs.rmSync(dir, { recursive: true });
});
