import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { discoverArchitecture } from "../src/core/architecture/discover";
import { otherUsages, usagePath } from "../src/core/architecture/shared";
import { linkDirectory } from "../src/core/platform";
import { nextjs } from "../src/frameworks/nextjs";

const fixture = fs.realpathSync(path.resolve(import.meta.dirname, "../fixtures/nextjs-app"));

describe("architecture discovery", () => {
  const model = discoverArchitecture(fixture, nextjs);
  const names = (id: string) => model.nodes[id]!.children.map((c) => model.nodes[c]!.name);

  it("detects the Next.js fixture", () => {
    expect(nextjs.detect(fixture).supported).toBe(true);
    expect(nextjs.detect(path.resolve(fixture, "../..")).supported).toBe(false);
  });

  it("finds routes and nested components", () => {
    expect(names("page:/")).toEqual(["Header", "Statistics", "ProjectList"]);
    expect(names("page://Statistics")).toEqual(["StatCard"]);
    expect(model.nodes["page:/projects/[id]"]).toBeDefined();
    expect(model.nodes["page:/settings/SettingsForm"]!.definition!.source.file).toBe("components/settings-form.tsx");
    expect(names("page:/settings")).toEqual(["Header", "SettingsForm", "MaybePromo"]);
    expect(names("page:/settings/MaybePromo")).toEqual(["Promo", "Runtime"]);
    expect(model.nodes["page:/settings/MaybePromo/Promo"]!.definition!.source.file).toBe("components/promo.tsx");
  });

  it("marks relationships discovery cannot confirm", () => {
    const runtime = model.nodes["page:/settings/MaybePromo/Runtime"]!;
    expect(runtime.uncertain).toMatch(/Runtime/);
    expect(runtime.definition).toBeUndefined();
    const confirmed = discoverArchitecture(fixture, nextjs, { confirm: [runtime.id] });
    expect(confirmed.nodes[runtime.id]!.uncertain).toBeUndefined();
    const hidden = discoverArchitecture(fixture, nextjs, { hide: [runtime.id] });
    expect(hidden.nodes[runtime.id]).toBeUndefined();
    const moved = discoverArchitecture(fixture, nextjs, { reparent: { [runtime.id]: "page:/settings" } });
    expect(moved.nodes[runtime.id]!.parentId).toBe("page:/settings");
    expect(moved.nodes[runtime.id]!.uncertain).toBeUndefined();
    expect(moved.nodes["page:/settings"]!.children).toContain(runtime.id);
    expect(moved.nodes["page:/settings/MaybePromo"]!.children).not.toContain(runtime.id);
  });

  it("skips providers", () => {
    expect(names("layout:/")).toEqual(["Sidebar"]);
  });

  it("links each usage of a shared component to the same definition", () => {
    const headers = ["page://Header", "page:/projects/[id]/Header", "page:/settings/Header"];
    const cards = ["page://Statistics/StatCard", "page:/projects/[id]/StatCard"];
    expect(new Set(headers.map((id) => model.nodes[id]!.definition!.id)).size).toBe(1);
    expect(new Set(cards.map((id) => model.nodes[id]!.definition!.id)).size).toBe(1);
    expect(otherUsages(model, "page://Header").map((node) => node.id).sort()).toEqual(["page:/projects/[id]/Header", "page:/settings/Header"]);
    expect(usagePath(model, "page:/settings/Header")).toBe("/settings › Header");
    expect(otherUsages(model, "page://Statistics")).toEqual([]);
  });

  it("discovers a page and component after they are implemented", () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-arch-")));
    try {
      for (const name of fs.readdirSync(fixture)) {
        if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
        fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
      }
      linkDirectory(path.join(fixture, "node_modules"), path.join(dir, "node_modules"));
      fs.mkdirSync(path.join(dir, "app/billing"));
      fs.writeFileSync(path.join(dir, "components/billing-form.tsx"), `export function BillingForm() {\n  return <form className="card">Plan</form>;\n}\n`);
      fs.writeFileSync(
        path.join(dir, "app/billing/page.tsx"),
        `import { Header } from "@/components/header";\nimport { BillingForm } from "@/components/billing-form";\nexport default function BillingPage() {\n  return (\n    <>\n      <Header title="Billing" />\n      <BillingForm />\n    </>\n  );\n}\n`,
      );
      const created = discoverArchitecture(dir, nextjs);
      expect(created.nodes["page:/billing"]).toBeDefined();
      expect(created.nodes["page:/billing"]!.children.map((id) => created.nodes[id]!.name)).toEqual(["Header", "BillingForm"]);
      expect(created.nodes["page:/billing/BillingForm"]!.definition!.source.file).toBe("components/billing-form.tsx");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("resolves forwardRef components, hides UI primitives and skips library icon aliases", () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-arch-hoc-")));
    try {
      for (const name of fs.readdirSync(fixture)) {
        if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
        fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
      }
      const modules = path.join(dir, "node_modules");
      fs.mkdirSync(modules);
      for (const name of fs.readdirSync(path.join(fixture, "node_modules"))) {
        linkDirectory(path.join(fixture, "node_modules", name), path.join(modules, name));
      }
      fs.mkdirSync(path.join(modules, "fake-icons"));
      fs.writeFileSync(path.join(modules, "fake-icons/package.json"), `{ "name": "fake-icons", "types": "index.d.ts", "main": "index.js" }\n`);
      fs.writeFileSync(path.join(modules, "fake-icons/index.d.ts"), `import type { ForwardRefExoticComponent } from "react";\nexport declare const Star: ForwardRefExoticComponent<{ size?: number }>;\n`);
      fs.writeFileSync(path.join(modules, "fake-icons/index.js"), `exports.Star = function Star() { return null; };\n`);
      fs.mkdirSync(path.join(dir, "components/ui"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "components/banner.tsx"),
        `import { forwardRef } from "react";\nexport const Banner = forwardRef<HTMLDivElement, { title: string }>(function Banner({ title }, ref) {\n  return <div ref={ref}>{title}</div>;\n});\n`,
      );
      fs.writeFileSync(
        path.join(dir, "components/ui/card.tsx"),
        `import { forwardRef } from "react";\nexport const Card = forwardRef<HTMLDivElement, { title: string }>(function Card({ title }, ref) {\n  return <div ref={ref}>{title}</div>;\n});\n`,
      );
      fs.writeFileSync(
        path.join(dir, "app/page.tsx"),
        `import type { ComponentType } from "react";\nimport { Star } from "fake-icons";\nimport { Banner } from "@/components/banner";\nimport { Card } from "@/components/ui/card";\nconst icons = { star: Star };\nconst items: { icon: ComponentType }[] = [{ icon: Star }];\nexport default function DashboardPage() {\n  const Icon = icons.star;\n  const Chosen = true ? Star : Star;\n  return (\n    <>\n      <Banner title="Hello" />\n      <Card title="Primitive" />\n      <Icon />\n      <Chosen />\n      {items.map((item) => {\n        const ItemIcon = item.icon;\n        return <ItemIcon key="star" />;\n      })}\n    </>\n  );\n}\n`,
      );
      const created = discoverArchitecture(dir, nextjs);
      expect(created.nodes["page:/"]!.children.map((id) => created.nodes[id]!.name)).toEqual(["Banner"]);
      expect(created.nodes["page://Banner"]!.definition!.source.file).toBe("components/banner.tsx");
      expect(created.nodes["page://Banner"]!.definition!.needsProps).toBe(true);
      expect(created.nodes["page://Card"]).toBeUndefined();
      expect(created.nodes["page://Icon"]).toBeUndefined();
      expect(created.nodes["page://Chosen"]).toBeUndefined();
      expect(created.nodes["page://ItemIcon"]).toBeUndefined();
      expect(created.nodes["page://Banner"]!.uncertain).toBeUndefined();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("applies metadata", () => {
    const m = discoverArchitecture(fixture, nextjs, { hide: ["ProjectList"], include: ["Providers"], rename: { "page:/": "Dashboard", missing: "x" } });
    expect(m.nodes["page:/"]!.name).toBe("Dashboard");
    expect(m.nodes["page://ProjectList"]).toBeUndefined();
    expect(m.nodes["layout://Providers"]).toBeDefined();
    expect(m.warnings).toContain("Metadata refers to a missing node: missing.");
  });
});
