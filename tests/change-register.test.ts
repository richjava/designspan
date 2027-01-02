import { expect, test } from "vitest";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { changeRegister } from "../src/core/previews/register";

const model: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "demo", parentId: null, children: ["page:/"] },
    "page:/": { id: "page:/", type: "page", name: "/", parentId: "app", children: ["page://Statistics"], route: "/", definition: { id: "app/page.tsx#Home", exportName: "default", source: { file: "app/page.tsx", line: 1 }, needsProps: false } },
    "page://Statistics": { id: "page://Statistics", type: "component", name: "Statistics", parentId: "page:/", children: [], definition: { id: "components/statistics.tsx#Statistics", exportName: "Statistics", source: { file: "components/statistics.tsx", line: 1 }, needsProps: false } },
    "ds:library/button": { id: "ds:library/button", type: "component", name: "Button", parentId: "app", children: [], definition: { id: "components/ui/button.tsx#Button", exportName: "Button", source: { file: "components/ui/button.tsx", line: 1 }, needsProps: true } },
  },
};

test("the change register separates foundations, components and helpers", () => {
  const register = changeRegister(["app/globals.css", "components/ui/button.tsx", "lib/data.ts"], "", model, model);
  expect(register.foundations).toEqual(["app/globals.css"]);
  expect(register.components).toEqual(["components/ui/button.tsx"]);
  expect(register.helpers).toEqual(["lib/data.ts"]);
  expect(register.refresh).toBe("all");
});

test("a library component change refreshes that specimen and leaves unrelated nodes", () => {
  const register = changeRegister(["components/ui/button.tsx"], "", model, model);
  expect(register.components).toEqual(["components/ui/button.tsx"]);
  expect(register.refresh).not.toBe("all");
  const ids = register.refresh as Set<string>;
  expect(ids.has("ds:library/button")).toBe(true);
  expect(ids.has("page://Statistics")).toBe(false);
});
