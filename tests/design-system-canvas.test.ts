import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  defaultDesignSystemConfig,
  ensureDesignSystemConfig,
  loadDesignSystemView,
  mergeDefaultContainers,
  readDesignSystemConfig,
  writeDesignSystemConfig,
} from "../src/core/design-system-canvas";
import { containersForFile, designSystemScopeName, findContainer, flattenContainers, historyContainerIds } from "../src/core/design-system-types";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  dirs.length = 0;
});

function project(files: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-ds-canvas-"));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, ".cockpit"), { recursive: true });
  for (const [file, contents] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), contents);
  }
  return dir;
}

test("missing default Foundations containers are filled after load", () => {
  const merged = mergeDefaultContainers({
    version: 1,
    setup: "ready",
    roots: [{ id: "foundations", label: "Foundations", kind: "foundations", children: [{ id: "foundations/color", label: "Brand", kind: "token-set" }] }],
  });
  const foundations = merged.roots.find((root) => root.id === "foundations")!;
  expect(foundations.children?.map((child) => child.id)).toEqual([
    "foundations/color",
    "foundations/typography",
    "foundations/grid",
    "foundations/spacing",
    "foundations/corners",
    "foundations/iconography",
    "foundations/motion",
  ]);
  expect(foundations.children?.[0]?.label).toBe("Brand");
  expect(merged.roots.some((root) => root.id === "library")).toBe(true);
});

test("nested config containers stay, and token values are reread from code", () => {
  const dir = project({
    "app/globals.css": ":root { --accent: #2563eb; --space-2: 8px; --radius: 10px; --motion-fast: 100ms; }\n",
    ".cockpit/design-system.json": JSON.stringify({
      version: 1,
      setup: "ready",
      roots: [
        {
          id: "foundations",
          label: "Foundations",
          kind: "foundations",
          children: [
            { id: "foundations/color", label: "Colour", kind: "group", children: [{ id: "foundations/color/brand", label: "Brand", kind: "token-set", tokens: ["--accent"] }] },
          ],
        },
        { id: "library", label: "Component library", kind: "library", children: [] },
      ],
    }),
  });
  const view = loadDesignSystemView(dir);
  const brand = findContainer(view, "ds:foundations/color/brand");
  expect(brand?.tokens).toEqual([expect.objectContaining({ name: "--accent", value: "#2563eb" })]);
  expect(findContainer(view, "ds:foundations/spacing")?.tokens.some((token) => token.name === "--space-2")).toBe(true);
  expect(designSystemScopeName(view, "ds:foundations/motion")).toBe("Design system › Foundations › Motion");
  expect(findContainer(view, "ds:foundations/motion")?.tokens.some((token) => token.name === "--motion-fast")).toBe(true);
  expect(findContainer(view, "ds:foundations/iconography")?.kind).toBe("group");
  expect(findContainer(view, "ds:foundations/iconography/tokens")?.empty).toBe(true);
  expect(findContainer(view, "ds:foundations/iconography/icons")?.empty).toBe(true);
});

test("Iconography lists tokens and actual icon files, including sizes", () => {
  const dir = project({
    "app/globals.css": ":root { --icon-stroke: 1.5; --icon-size: 16px; }\n",
    "icons/check.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"></svg>\n',
    "icons/menu.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"></svg>\n',
    ".cockpit/design-system.json": JSON.stringify({
      version: 1,
      setup: "ready",
      roots: [
        { id: "foundations", label: "Foundations", kind: "foundations", children: [{ id: "foundations/iconography", label: "Iconography", kind: "token-set", tokens: ["--icon-stroke"] }] },
        { id: "library", label: "Component library", kind: "library", children: [] },
      ],
    }),
  });
  const view = loadDesignSystemView(dir);
  const tokens = findContainer(view, "ds:foundations/iconography/tokens");
  const icons = findContainer(view, "ds:foundations/iconography/icons");
  expect(tokens?.tokens.map((token) => token.name)).toEqual(["--icon-stroke"]);
  expect(icons?.icons.map((icon) => icon.name)).toEqual(["check.svg", "menu.svg"]);
  expect(icons?.icons.map((icon) => icon.size)).toEqual(["16", "24"]);
  expect(readDesignSystemConfig(dir)?.roots.find((root) => root.id === "foundations")?.children?.find((child) => child.id === "foundations/iconography")?.kind).toBe("group");
});

test("setup writes a skeleton with empty Foundations when the agent is unavailable", () => {
  const dir = project({
    "app/globals.css": ":root { --accent: #2563eb; }\n",
    "components/ui/button.tsx": "export function Button() { return null; }\n",
  });
  const config = ensureDesignSystemConfig(dir, { agentAvailable: false });
  expect(config.setup).toBe("skeleton");
  expect(readDesignSystemConfig(dir)?.roots.find((root) => root.id === "library")?.children?.[0]).toMatchObject({ id: "library/button", source: "components/ui/button.tsx" });
  const view = loadDesignSystemView(dir);
  expect(findContainer(view, "ds:foundations/color")?.tokens[0]?.value).toBe("#2563eb");
  expect(findContainer(view, "ds:library/button")?.label).toBe("Button");
  expect(findContainer(view, "ds:library/button")?.unused).toBe(true);
});

test("the library leads with components the app uses and marks unused entries", () => {
  const dir = project({
    "app/page.tsx": 'import { Header } from "@/components/header";\nexport default function Page() { return <Header />; }\n',
    "components/header.tsx": 'import { Button } from "@/components/ui/button";\nexport function Header() { return <Button />; }\n',
    "components/ui/button.tsx": "export function Button() { return null; }\n",
    "components/ui/card.tsx": "export function Card() { return null; }\n",
    "app/cockpit-preview/card/page.tsx": 'import { Card } from "@/components/ui/card";\nexport default function CockpitPreview() { return <Card />; }\n',
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
    ".cockpit/design-system.json": JSON.stringify({
      version: 1,
      setup: "ready",
      roots: [
        { id: "foundations", label: "Foundations", kind: "foundations", children: [] },
        {
          id: "library",
          label: "Component library",
          kind: "library",
          children: [
            { id: "library/button", label: "Button", kind: "component", source: "components/ui/button.tsx", exportName: "Button" },
            { id: "library/card", label: "Card", kind: "component", source: "components/ui/card.tsx", exportName: "Card" },
          ],
        },
      ],
    }),
  });
  const view = loadDesignSystemView(dir);
  const library = findContainer(view, "ds:library")!.children;
  expect(library.map((item) => item.label)).toEqual(["Button", "Header", "Card"]);
  expect(findContainer(view, "ds:library/header")).toMatchObject({ label: "Header", source: "components/header.tsx", unused: false });
  expect(findContainer(view, "ds:library/button")).toMatchObject({ label: "Button", unused: false });
  expect(findContainer(view, "ds:library/card")).toMatchObject({ label: "Card", unused: true });
  expect(library.some((item) => item.label === "Page")).toBe(false);
});

test("setup leaves a pending config when the agent is available", () => {
  const dir = project({
    "app/page.tsx": 'import { Header } from "@/components/header";\nexport default function Page() { return <Header />; }\n',
    "app/globals.css": ":root { --accent: #2563eb; --space-2: 8px; }\n",
    "components/header.tsx": "export function Header() { return null; }\n",
    "components/ui/button.tsx": "export function Button() { return null; }\n",
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
  });
  const config = ensureDesignSystemConfig(dir, { agentAvailable: true });
  expect(config.setup).toBe("pending");
  expect(fs.existsSync(path.join(dir, ".cockpit/design-system.json"))).toBe(true);
  expect(config.roots.find((root) => root.id === "library")?.children?.map((child) => child.label)).toEqual(["Header", "Button"]);
  expect(config.roots.find((root) => root.id === "foundations")?.children?.find((child) => child.id === "foundations/color")?.tokens).toContain("--accent");
  expect(config.roots.find((root) => root.id === "foundations")?.children?.find((child) => child.id === "foundations/spacing")?.tokens).toContain("--space-2");
});

test("an existing ready config is kept on later loads", () => {
  const dir = project();
  writeDesignSystemConfig(dir, { ...defaultDesignSystemConfig("ready"), setup: "ready" });
  expect(ensureDesignSystemConfig(dir, { agentAvailable: false }).setup).toBe("ready");
});

test("a ready config that removed unused library components keeps them out on the next load", () => {
  const dir = project({
    "app/page.tsx": 'import { Header } from "@/components/header";\nexport default function Page() { return <Header />; }\n',
    "components/header.tsx": "export function Header() { return null; }\n",
    "components/ui/card.tsx": "export function Card() { return null; }\n",
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
    ".cockpit/design-system.json": JSON.stringify({
      version: 1,
      setup: "ready",
      roots: [
        { id: "foundations", label: "Foundations", kind: "foundations", children: [] },
        {
          id: "library",
          label: "Component library",
          kind: "library",
          children: [{ id: "library/header", label: "Header", kind: "component", source: "components/header.tsx", exportName: "Header" }],
        },
      ],
    }),
  });
  const config = ensureDesignSystemConfig(dir, { agentAvailable: true });
  expect(config.roots.find((root) => root.id === "library")?.children?.map((child) => child.label)).toEqual(["Header"]);
  expect(readDesignSystemConfig(dir)?.roots.find((root) => root.id === "library")?.children?.map((child) => child.label)).toEqual(["Header"]);
  const view = loadDesignSystemView(dir);
  expect(findContainer(view, "ds:library/card")).toBeNull();
  expect(flattenContainers(view).filter((item) => item.kind === "component").map((item) => item.label)).toEqual(["Header"]);
});

test("a ready config missing used library components is populated on the next load", () => {
  const dir = project({
    "app/page.tsx": 'import { Header } from "@/components/header";\nexport default function Page() { return <Header />; }\n',
    "components/header.tsx": "export function Header() { return null; }\n",
    "components/ui/button.tsx": "export function Button() { return null; }\n",
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
    ".cockpit/design-system.json": JSON.stringify({
      version: 1,
      setup: "ready",
      roots: [
        { id: "foundations", label: "Foundations", kind: "foundations", children: [] },
        {
          id: "library",
          label: "Component library",
          kind: "library",
          children: [{ id: "library/button", label: "Button", kind: "component", source: "components/ui/button.tsx", exportName: "Button" }],
        },
      ],
    }),
  });
  const config = ensureDesignSystemConfig(dir, { agentAvailable: true });
  expect(config.setup).toBe("ready");
  expect(config.roots.find((root) => root.id === "library")?.children?.map((child) => child.label)).toEqual(["Header", "Button"]);
  expect(JSON.stringify(ensureDesignSystemConfig(dir, { agentAvailable: true }))).toBe(JSON.stringify(config));
});

test("history container ids include descendants and files map to those containers", () => {
  const dir = project({
    "app/globals.css": ":root { --accent: blue; }\n",
    "components/header.tsx": "export function Header() { return null; }\n",
    ".cockpit/design-system.json": JSON.stringify({
      version: 1,
      setup: "ready",
      roots: [
        { id: "foundations", label: "Foundations", kind: "foundations", children: [{ id: "foundations/color", label: "Colour", kind: "token-set", files: ["app/globals.css"] }] },
        { id: "library", label: "Component library", kind: "library", children: [{ id: "library/header", label: "Header", kind: "component", source: "components/header.tsx", exportName: "Header", files: ["components/header.tsx"] }] },
      ],
    }),
  });
  const view = loadDesignSystemView(dir);
  expect(historyContainerIds(view, "ds:foundations")).toEqual(expect.arrayContaining(["ds:foundations", "ds:foundations/color"]));
  expect(containersForFile(view, "app/globals.css")).toContain("ds:foundations/color");
  expect(containersForFile(view, "components/header.tsx")).toContain("ds:library/header");
});
