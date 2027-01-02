import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { discoverArchitecture } from "../src/core/architecture/discover";
import { ensureGeneratedHarnesses, GENERATED_HARNESS, harnessFor } from "../src/core/previews/harness";
import { linkDirectory } from "../src/core/platform";
import { nextjs } from "../src/frameworks/nextjs";

const fixture = fs.realpathSync(path.resolve(import.meta.dirname, "../fixtures/nextjs-app"));

describe("generated harnesses", () => {
  let dir: string;

  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("writes sample props for components that need them", () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-harness-")));
    for (const name of fs.readdirSync(fixture)) {
      if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
      fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
    }
    linkDirectory(path.join(fixture, "node_modules"), path.join(dir, "node_modules"));
    const model = discoverArchitecture(dir, nextjs);
    ensureGeneratedHarnesses(dir, model);

    const header = model.nodes["page://Header"]!;
    const card = model.nodes["page://Statistics/StatCard"]!;
    const headerFile = harnessFor(dir, header);
    const cardFile = harnessFor(dir, card);
    expect(headerFile).toBeTruthy();
    expect(cardFile).toBeTruthy();
    const headerSource = fs.readFileSync(path.join(dir, headerFile!), "utf8");
    const cardSource = fs.readFileSync(path.join(dir, cardFile!), "utf8");
    expect(headerSource.startsWith(GENERATED_HARNESS)).toBe(true);
    expect(headerSource).toContain("title=");
    expect(cardSource).toContain("stat=");
    expect(cardSource).toContain('"label":');
    expect(headerSource).not.toContain("children=");
    expect(cardSource).not.toContain("children=");
  });

  it("nests required children and samples a status union", () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-harness-children-")));
    for (const name of fs.readdirSync(fixture)) {
      if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
      fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
    }
    linkDirectory(path.join(fixture, "node_modules"), path.join(dir, "node_modules"));
    fs.writeFileSync(
      path.join(dir, "components/banner.tsx"),
      `export function Banner({ title, children }: { title: string; children: React.ReactNode }) {\n  return <div>{title}{children}</div>;\n}\n`,
    );
    fs.writeFileSync(
      path.join(dir, "components/status.tsx"),
      `type Status = "pending" | "verified";\nexport function StatusCard({ status }: { status: Status }) {\n  return <p>{status}</p>;\n}\n`,
    );
    fs.writeFileSync(
      path.join(dir, "app/page.tsx"),
      `import { Header } from "@/components/header";\nimport { Banner } from "@/components/banner";\nimport { StatusCard } from "@/components/status";\nimport { Statistics } from "@/components/statistics";\nimport { ProjectList } from "@/components/project-list";\nexport default function DashboardPage() {\n  return (\n    <>\n      <Header title="Dashboard" />\n      <Banner title="Hello">Hi</Banner>\n      <StatusCard status="pending" />\n      <Statistics />\n      <ProjectList />\n    </>\n  );\n}\n`,
    );
    const model = discoverArchitecture(dir, nextjs);
    ensureGeneratedHarnesses(dir, model);
    const banner = Object.values(model.nodes).find((node) => node.name === "Banner")!;
    const status = Object.values(model.nodes).find((node) => node.name === "StatusCard")!;
    const bannerSource = fs.readFileSync(path.join(dir, harnessFor(dir, banner)!), "utf8");
    const statusSource = fs.readFileSync(path.join(dir, harnessFor(dir, status)!), "utf8");
    expect(bannerSource).toContain("title=");
    expect(bannerSource).toContain(">Sample</Target>");
    expect(bannerSource).not.toContain("children=");
    expect(statusSource).toContain('status={"pending"}');
  });

  it("writes sample props for a forwardRef component", () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-harness-fwd-")));
    for (const name of fs.readdirSync(fixture)) {
      if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
      fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
    }
    linkDirectory(path.join(fixture, "node_modules"), path.join(dir, "node_modules"));
    fs.writeFileSync(
      path.join(dir, "components/banner.tsx"),
      `import { forwardRef } from "react";\nexport const Banner = forwardRef<HTMLDivElement, { title: string }>(function Banner({ title }, ref) {\n  return <div ref={ref}>{title}</div>;\n});\n`,
    );
    fs.writeFileSync(
      path.join(dir, "app/page.tsx"),
      `import { Header } from "@/components/header";\nimport { Banner } from "@/components/banner";\nimport { Statistics } from "@/components/statistics";\nimport { ProjectList } from "@/components/project-list";\nexport default function DashboardPage() {\n  return (\n    <>\n      <Header title="Dashboard" />\n      <Banner title="Hello" />\n      <Statistics />\n      <ProjectList />\n    </>\n  );\n}\n`,
    );
    const model = discoverArchitecture(dir, nextjs);
    ensureGeneratedHarnesses(dir, model);
    const banner = model.nodes["page://Banner"]!;
    const file = harnessFor(dir, banner);
    expect(file).toBeTruthy();
    expect(fs.readFileSync(path.join(dir, file!), "utf8")).toContain("title=");
  });

  it("leaves a custom harness in place", () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-harness-")));
    for (const name of fs.readdirSync(fixture)) {
      if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
      fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
    }
    linkDirectory(path.join(fixture, "node_modules"), path.join(dir, "node_modules"));
    const model = discoverArchitecture(dir, nextjs);
    const header = model.nodes["page://Header"]!;
    fs.mkdirSync(path.join(dir, ".cockpit/previews"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".cockpit/previews/Header.tsx"), "export default function Preview() { return null; }\n");
    ensureGeneratedHarnesses(dir, model);
    expect(fs.readFileSync(path.join(dir, ".cockpit/previews/Header.tsx"), "utf8")).toContain("return null");
    expect(harnessFor(dir, header)).toBe(".cockpit/previews/Header.tsx");
  });
});
