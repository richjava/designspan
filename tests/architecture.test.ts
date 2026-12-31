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
    expect(names("page:/settings/MaybePromo")).toEqual(["Promo", "View"]);
    expect(model.nodes["page:/settings/MaybePromo/Promo"]!.definition!.source.file).toBe("components/promo.tsx");
  });

  it("marks relationships discovery cannot confirm", () => {
    const view = model.nodes["page:/settings/MaybePromo/View"]!;
    expect(view.uncertain).toMatch(/View/);
    expect(view.definition).toBeUndefined();
    const confirmed = discoverArchitecture(fixture, nextjs, { confirm: [view.id] });
    expect(confirmed.nodes[view.id]!.uncertain).toBeUndefined();
    const hidden = discoverArchitecture(fixture, nextjs, { hide: [view.id] });
    expect(hidden.nodes[view.id]).toBeUndefined();
    const moved = discoverArchitecture(fixture, nextjs, { reparent: { [view.id]: "page:/settings" } });
    expect(moved.nodes[view.id]!.parentId).toBe("page:/settings");
    expect(moved.nodes[view.id]!.uncertain).toBeUndefined();
    expect(moved.nodes["page:/settings"]!.children).toContain(view.id);
    expect(moved.nodes["page:/settings/MaybePromo"]!.children).not.toContain(view.id);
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

  it("applies metadata", () => {
    const m = discoverArchitecture(fixture, nextjs, { hide: ["ProjectList"], include: ["Providers"], rename: { "page:/": "Dashboard", missing: "x" } });
    expect(m.nodes["page:/"]!.name).toBe("Dashboard");
    expect(m.nodes["page://ProjectList"]).toBeUndefined();
    expect(m.nodes["layout://Providers"]).toBeDefined();
    expect(m.warnings).toContain("Metadata refers to a missing node: missing.");
  });
});
