import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { discoverArchitecture } from "../src/core/architecture/discover";
import { installSiteScope } from "../src/core/site-scope/install";
import { definitionMark, siteMarks } from "../src/core/site-scope/marks";
import { transformSiteSource } from "../src/core/site-scope/transform";
import { injectSiteHighlight, SITE_HIGHLIGHT_PATH } from "../src/core/site-scope/highlight";
import { prepareSiteConfig, SITE_SCOPE_MARK } from "../src/frameworks/nextjs/site-config";
import { nextjs } from "../src/frameworks/nextjs";

const fixture = fs.realpathSync(path.resolve(import.meta.dirname, "../fixtures/nextjs-app"));

it("marks page usages and shared component definitions", () => {
  const model = discoverArchitecture(fixture, nextjs);
  const marks = siteMarks(fixture, model);
  expect(marks.files["app/page.tsx"]?.root).toBe("page:/");
  expect(marks.files["app/page.tsx"]?.usages).toEqual(expect.arrayContaining([{ tags: expect.arrayContaining(["Header"]), id: "page://Header" }]));
  expect(marks.files["app/layout.tsx"]?.root).toBe("layout:/");
  expect(marks.files["components/header.tsx"]?.root).toBe(definitionMark("components/header.tsx#Header"));
  expect(marks.files["components/header.tsx"]?.usages).toEqual(expect.arrayContaining([{ tags: expect.arrayContaining(["UserMenu"]), id: definitionMark("components/user-menu.tsx#UserMenu") }]));
});

it("wraps Header on the home page and marks the root layout without shifting layout", () => {
  const model = discoverArchitecture(fixture, nextjs);
  const marks = siteMarks(fixture, model);
  const page = transformSiteSource(fs.readFileSync(path.join(fixture, "app/page.tsx"), "utf8"), "app/page.tsx", marks);
  expect(page).toContain('from "../.cockpit/site-scope"');
  expect(page).toContain('<CockpitScope id="page://Header"><Header title="Dashboard" /></CockpitScope>');
  expect(page).toContain('<CockpitScope id="page:/">');
  const layout = transformSiteSource(fs.readFileSync(path.join(fixture, "app/layout.tsx"), "utf8"), "app/layout.tsx", marks);
  expect(layout).toContain('<html lang="en" data-cockpit-node="layout:/">');
  expect(layout).toContain('<CockpitScope id="layout://Sidebar"><Sidebar /></CockpitScope>');
  const header = transformSiteSource(fs.readFileSync(path.join(fixture, "components/header.tsx"), "utf8"), "components/header.tsx", marks);
  expect(header).toContain(`<CockpitScope id="${definitionMark("components/header.tsx#Header")}">`);
  expect(header).toContain(`<CockpitScope id="${definitionMark("components/user-menu.tsx#UserMenu")}"><UserMenu /></CockpitScope>`);
});

it("installs Site markers in the workspace and wraps the Next config", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "designspan-site-"));
  fs.cpSync(fixture, dir, { recursive: true, filter: (from) => !from.includes(`${path.sep}node_modules`) && !from.includes(`${path.sep}.next`) });
  const model = discoverArchitecture(fixture, nextjs);
  installSiteScope(dir, model);
  prepareSiteConfig(dir);
  expect(fs.readFileSync(path.join(dir, "next.config.js"), "utf8")).toContain(SITE_SCOPE_MARK);
  expect(fs.readFileSync(path.join(dir, "next.config.ts"), "utf8")).toContain("NextConfig");
  expect(fs.readFileSync(path.join(dir, "app/page.tsx"), "utf8")).toContain('<Header title="Dashboard" />');
  expect(fs.readFileSync(path.join(dir, "app/page.tsx"), "utf8")).not.toContain("CockpitScope");
});

it("injects the Site highlight script into HTML", () => {
  expect(injectSiteHighlight("<html><body>Hi</body></html>")).toContain(SITE_HIGHLIGHT_PATH);
});
