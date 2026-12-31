import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { summariseDesignSystem } from "../src/core/design-system";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  dirs.length = 0;
});

function project(files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-ds-"));
  dirs.push(dir);
  for (const [file, contents] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), contents);
  }
  return dir;
}

test("the design-system summary points at existing files and does not copy their contents", () => {
  const dir = project({
    "package.json": JSON.stringify({ dependencies: { tailwindcss: "4.0.0", "@radix-ui/react-dialog": "1.0.0" } }),
    "app/globals.css": ":root { --accent: #2563eb; }\n",
    "tailwind.config.ts": "export default {}\n",
    "components/ui/button.tsx": "export function Button() { return null; }\n",
    "app/page.module.css": ".page { color: red; }\n",
    "components/header.tsx": "export function Header() { return null; }\n",
  });
  const summary = summariseDesignSystem(dir);
  expect(summary.styling).toEqual(["css", "css-modules", "css-variables", "tailwind"]);
  expect(summary.libraries).toEqual(["radix"]);
  expect(summary.tokens).toEqual(["app/globals.css"]);
  expect(summary.styles).toEqual(["app/globals.css"]);
  expect(summary.components).toEqual(["components/ui/button.tsx"]);
  expect(summary.config).toEqual(["tailwind.config.ts"]);
  expect(summary.directories).toEqual(["components/ui"]);
  expect(JSON.stringify(summary)).not.toContain("#2563eb");
  expect(JSON.stringify(summary)).not.toContain("--accent");
  expect(summary.components).not.toContain("components/header.tsx");
});

test("the fixture summary names its token file", () => {
  const summary = summariseDesignSystem(path.join(process.cwd(), "fixtures/nextjs-app"));
  expect(summary.tokens).toContain("app/globals.css");
  expect(summary.styles).toContain("app/globals.css");
  expect(summary.styling).toContain("css-variables");
  expect(JSON.stringify(summary)).not.toContain("#2563eb");
  expect(JSON.stringify(summary)).not.toContain("--accent");
  expect(fs.readdirSync(path.join(process.cwd(), "fixtures/nextjs-app")).some((name) => /design-system-summary|tokens\.json/.test(name))).toBe(false);
});
