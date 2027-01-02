import { expect, it } from "vitest";
import { sitePath } from "../src/ui/app/site-path";
import type { ArchitectureModel } from "../src/core/architecture/types";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/", "page:/blog/[slug]"] },
    "page:/": { id: "page:/", type: "page", name: "Home", parentId: "app", route: "/", children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "page:/", children: [] },
    "page:/blog/[slug]": { id: "page:/blog/[slug]", type: "page", name: "Post", parentId: "app", route: "/blog/[slug]", children: [] },
  },
};

it("opens Site at the selected page and falls back to /", () => {
  expect(sitePath(model, null)).toBe("/");
  expect(sitePath(model, "page:/")).toBe("/");
  expect(sitePath(model, "card")).toBe("/");
  expect(sitePath(model, "page:/blog/[slug]")).toBe("/");
});
