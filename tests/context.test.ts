import { expect, test } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { availableContexts, contextNode, parentContextNode, parsePreviewKey, previewKey } from "../src/core/previews/context";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "demo", parentId: null, children: ["layout:/", "page:/"] },
    "layout:/": { id: "layout:/", type: "layout", name: "Root layout", parentId: "app", children: ["layout://Header"], route: "/" },
    "layout://Header": { id: "layout://Header", type: "component", name: "Header", parentId: "layout:/", children: [] },
    "page:/": { id: "page:/", type: "page", name: "/", parentId: "app", children: ["page://Statistics"], route: "/" },
    "page://Statistics": { id: "page://Statistics", type: "component", name: "Statistics", parentId: "page:/", children: ["page://Statistics/StatCard"] },
    "page://Statistics/StatCard": { id: "page://Statistics/StatCard", type: "component", name: "StatCard", parentId: "page://Statistics", children: [] },
  },
};

test("preview keys keep isolated ids and suffix other contexts", () => {
  expect(previewKey("page:/")).toBe("page:/");
  expect(previewKey("page://Statistics/StatCard", "page")).toBe("page://Statistics/StatCard:page");
  expect(parsePreviewKey("page://Statistics/StatCard:parent")).toEqual({ nodeId: "page://Statistics/StatCard", context: "parent", viewport: { width: 1280, height: 800 } });
  expect(previewKey("page://Statistics/StatCard", "page", { width: 390, height: 844 })).toBe("page://Statistics/StatCard:page@390x844");
  expect(parsePreviewKey("page://Statistics/StatCard:page@390x844")).toEqual({ nodeId: "page://Statistics/StatCard", context: "page", viewport: { width: 390, height: 844 } });
});

test("context previews resolve parent and page nodes", () => {
  expect(contextNode(model, "page://Statistics/StatCard", "isolated")?.id).toBe("page://Statistics/StatCard");
  expect(contextNode(model, "page://Statistics/StatCard", "parent")?.id).toBe("page://Statistics");
  expect(contextNode(model, "page://Statistics/StatCard", "page")?.id).toBe("page:/");
  expect(parentContextNode(model, "page:/")?.id).toBe("layout:/");
  expect(availableContexts(model, "page://Statistics/StatCard")).toEqual(["isolated", "parent", "page"]);
  expect(availableContexts(model, "layout:/")).toEqual(["isolated", "page"]);
});
