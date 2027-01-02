import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AgentAdapter, AgentSession, AgentStartOptions } from "../src/agents/contract/types";
import type { ArchitectureModel } from "../src/core/architecture/types";
import { RequestService } from "../src/core/requests/service";
import type { RequestHost } from "../src/core/requests/types";
import { Store } from "../src/core/state/store";
import { VariationService } from "../src/core/variations/service";
import { Repo } from "../src/git/repo";

const baseModel: ArchitectureModel = {
  rootId: "app",
  warnings: [],
  nodes: {
    app: { id: "app", type: "application", name: "app", parentId: null, children: ["card"] },
    card: { id: "card", type: "component", name: "Card", parentId: "app", children: [], definition: { id: "card.tsx#Card", exportName: "Card", source: { file: "card.tsx", line: 1 }, needsProps: false } },
  },
};
let model: ArchitectureModel = baseModel;

function fakeAgent(script: (tools: AgentStartOptions["tools"], prompt: string) => Promise<void>): AgentAdapter {
  const session = (tools: AgentStartOptions["tools"]): AgentSession => {
    let cancelled = false;
    let release: (() => void) | undefined;
    return {
      id: "agent-1",
      async send(prompt, onEvent) {
        cancelled = false;
        onEvent({ type: "progress", text: "Working" });
        await Promise.race([
          script(tools, prompt),
          new Promise<void>((resolve) => {
            release = resolve;
          }),
        ]);
        return cancelled ? { status: "cancelled" } : { status: "finished", message: "Done." };
      },
      async cancel() {
        cancelled = true;
        release?.();
      },
      async dispose() {},
    };
  };
  return {
    id: "test",
    label: "Test",
    start: async (options) => session(options.tools),
    resume: async (_id, options) => session(options.tools),
  };
}

describe("requests", () => {
  let tmp: string, dir: string, root: string;
  let repo: Repo, store: Store, variations: VariationService, requests: RequestService;

  beforeEach(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-req-")));
    dir = path.join(tmp, "repo");
    root = path.join(tmp, "cache");
    fs.mkdirSync(dir);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Dev");
    git("config", "user.email", "dev@example.com");
    git("config", "commit.gpgsign", "false");
    fs.writeFileSync(path.join(dir, "card.tsx"), "card\n");
    fs.writeFileSync(path.join(dir, "package.json"), "{}\n");
    git("add", "-A");
    git("commit", "-qm", "init");
    repo = new Repo(dir);
    store = new Store(path.join(repo.gitDir, "cockpit"));
    model = structuredClone(baseModel);
    variations = new VariationService({ repo, store, root, architecture: () => model });
  });

  afterEach(() => {
    store.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const host = (): RequestHost => ({
    name: "app",
    framework: "nextjs",
    projectDir: dir,
    model: () => model,
    variations,
    designWorkspace: () => dir,
    workspaceRoot: () => root,
    previewState: () => undefined,
    renderPreview: async (id) => ({ nodeId: id, status: "ready", revision: "r" }),
    imagePath: () => null,
    reload: () => {
      try {
        repo.run("show", `${variations.line.current}:app/billing/page.tsx`);
        model = {
          ...baseModel,
          nodes: {
            ...baseModel.nodes,
            app: { ...baseModel.nodes.app!, children: ["card", "page:/billing"] },
            "page:/billing": { id: "page:/billing", type: "page", name: "/billing", parentId: "app", children: [] },
          },
        };
      } catch {}
    },
    progress: () => {},
    ask: () => {},
    report: () => {},
    focus: () => {},
  });

  const start = (adapter: AgentAdapter) => {
    requests = new RequestService(host(), store, () => variations.line.id, adapter, root);
    return requests;
  };

  const idle = async (ms = 2000) => {
    const steps = Math.ceil(ms / 20);
    for (let i = 0; i < steps && requests.state().running; i++) await new Promise((r) => setTimeout(r, 20));
  };

  it("lets the agent edit the design through cockpit tools", async () => {
    start(fakeAgent(async (tools) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      await call("get_context");
      const opened = (await call("open_workspace", { target: "design", nodeId: "card" })) as { path: string };
      fs.writeFileSync(path.join(opened.path, "card.tsx"), "updated\n");
      const finished = (await call("finish_edit", { target: "design", summary: "Update card" })) as { saved: boolean };
      expect(finished.saved).toBe(true);
      await call("report_result", { summary: "Updated the card.", scope: "card" });
    }));
    await requests.send({ message: "Make the card clearer", scope: "card" });
    await idle();
    expect(requests.state().messages.at(-1)?.text).toBe("Updated the card.");
    expect(repo.run("show", `${variations.line.current}:card.tsx`)).toBe("updated");
    expect(fs.readFileSync(path.join(dir, "card.tsx"), "utf8")).toBe("card\n");
  });

  it("includes exploration constraints in the request sent to the agent", async () => {
    let context: { constraints?: unknown } | undefined;
    const prompts: string[] = [];
    start(fakeAgent(async (tools, prompt) => {
      prompts.push(prompt);
      context = (await tools.find((tool) => tool.name === "get_context")!.execute({})) as { constraints?: unknown };
      await tools.find((tool) => tool.name === "report_result")!.execute({ summary: "Kept the layout." });
    }));
    await requests.send({
      message: "Make the card quieter",
      scope: "card",
      constraints: { layout: "keep", density: "compact", mayChange: ["spacing", "colour"] },
    });
    await idle();
    expect(prompts[0]).toContain('Constraints: {"layout":"keep","density":"compact","mayChange":["spacing","colour"]}');
    expect(prompts[0]).toContain("Keep the current layout. Density: compact. May change: spacing, colour.");
    expect(context?.constraints).toEqual({ layout: "keep", density: "compact", mayChange: ["spacing", "colour"] });
  });

  it("includes a chosen secondary state and records it on the variations", async () => {
    let context: { state?: unknown } | undefined;
    const prompts: string[] = [];
    start(fakeAgent(async (tools, prompt) => {
      prompts.push(prompt);
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((tool) => tool.name === name)!.execute(args);
      const worker = prompt.match(/Implement only variation (\S+)/);
      if (worker) {
        const opened = (await call("open_workspace", { target: worker[1] })) as { path: string };
        fs.writeFileSync(path.join(opened.path, "card.tsx"), "Quiet\n");
        await call("finish_edit", { target: worker[1], summary: "Quiet hover" });
        await call("report_result", { summary: "Finished hover." });
        return;
      }
      context = (await call("get_context")) as { state?: unknown };
      await call("create_exploration", { nodeId: "card", brief: "Hover", names: ["Quiet"] });
      await call("report_result", { summary: "Created hover options." });
    }));
    await requests.send({ message: "Show me three hover options for this.", scope: "card", kind: "explore", count: 3, state: "hover" });
    await idle();
    expect(prompts[0]).toContain("State: hover");
    expect(prompts[0]).toContain("preview applies hover");
    expect(context?.state).toBe("hover");
    expect(variations.open()[0]?.state).toBe("hover");
    expect(prompts.some((prompt) => prompt.includes("State: hover") && prompt.includes("Implement only variation"))).toBe(true);
  });

  it("includes a design-system summary that points at existing files", async () => {
    fs.writeFileSync(path.join(dir, "globals.css"), ":root { --accent: blue; }\n");
    let context: { designSystem?: { tokens?: string[]; styles?: string[] } } | undefined;
    start(fakeAgent(async (tools) => {
      context = (await tools.find((tool) => tool.name === "get_context")!.execute({})) as typeof context;
      await tools.find((tool) => tool.name === "report_result")!.execute({ summary: "Read the design system." });
    }));
    await requests.send({ message: "Make the card clearer", scope: "card" });
    await idle();
    expect(context?.designSystem?.tokens).toContain("globals.css");
    expect(context?.designSystem?.styles).toContain("globals.css");
    expect(JSON.stringify(context?.designSystem)).not.toContain("--accent");
  });

  it("selects a page the agent created", async () => {
    start(fakeAgent(async (tools) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      const opened = (await call("open_workspace", { target: "design", nodeId: "app" })) as { path: string };
      fs.mkdirSync(path.join(opened.path, "app/billing"), { recursive: true });
      fs.writeFileSync(path.join(opened.path, "app/billing/page.tsx"), "export default function BillingPage() { return <main>Billing</main>; }\n");
      await call("finish_edit", { target: "design", summary: "Add billing" });
      await call("report_result", { summary: "Added a billing page." });
    }));
    await requests.send({ message: "Add a billing page", scope: null });
    await idle();
    expect(requests.state().messages.at(-1)?.text).toBe("Added a billing page.");
    expect(requests.state().focus).toBe("page:/billing");
  });

  it("creates variations one after another", async () => {
    start(fakeAgent(async (tools) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      const created = (await call("create_exploration", { nodeId: "card", brief: "Options", names: ["Compact", "Wide"] })) as { variations: { id: string; name: string }[] };
      for (const v of created.variations) {
        const opened = (await call("open_workspace", { target: v.id })) as { path: string };
        fs.writeFileSync(path.join(opened.path, "card.tsx"), `${v.name}\n`);
        await call("finish_edit", { target: v.id, summary: v.name });
      }
      await call("report_result", { summary: "Two options are ready." });
    }));
    await requests.send({ message: "Show me two options", scope: "card", kind: "explore", count: 2 });
    await idle();
    expect(variations.open("card").map((v) => v.status)).toEqual(["candidate", "candidate"]);
    expect(variations.open("card").map((v) => v.report)).toEqual(["Two options are ready.", "Two options are ready."]);
    expect(requests.state().messages.at(-1)?.text).toBe("A: Compact, B: Wide are ready.");
  });

  it("refuses an exploration of the whole application", async () => {
    start(fakeAgent(async (tools) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      expect(() => call("create_exploration", { nodeId: "app", brief: "Three versions", names: ["One", "Two", "Three"] })).toThrow("An exploration needs a page, layout or component.");
      await call("ask_designer", { text: "Which page or component should I explore?", choices: ["Card"], ids: ["card"] });
    }));
    await requests.send({ message: "Show me three options for this.", scope: null, kind: "explore", count: 3 });
    await idle();
    expect(variations.open()).toEqual([]);
    expect(requests.state().question?.text).toBe("Which page or component should I explore?");
  });

  it("implements unfinished variations in parallel", async () => {
    let active = 0;
    let peak = 0;
    start(fakeAgent(async (tools, prompt) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      const worker = prompt.match(/Implement only variation (\S+)/);
      if (worker) {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 80));
        const opened = (await call("open_workspace", { target: worker[1] })) as { path: string };
        fs.writeFileSync(path.join(opened.path, "card.tsx"), `${worker[1]}\n`);
        await call("finish_edit", { target: worker[1], summary: worker[1]! });
        await call("report_result", { summary: `Finished ${worker[1]}` });
        active--;
        return;
      }
      await call("create_exploration", { nodeId: "card", brief: "Options", names: ["Compact", "Wide"] });
      await call("report_result", { summary: "Two options are ready." });
    }));
    await requests.send({ message: "Show me two options", scope: "card", kind: "explore", count: 2 });
    await idle();
    expect(variations.open("card").map((v) => v.status)).toEqual(["candidate", "candidate"]);
    expect(peak).toBe(2);
    expect(requests.state().messages.at(-1)?.text).toBe("A: Compact, B: Wide are ready.");
  });

  it("finishes an exploration when a worker stays open after saving", async () => {
    start(fakeAgent(async (tools, prompt) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      const worker = prompt.match(/Implement only variation (\S+)/);
      if (worker) {
        const opened = (await call("open_workspace", { target: worker[1] })) as { path: string };
        fs.writeFileSync(path.join(opened.path, "card.tsx"), `${worker[1]}\n`);
        await call("finish_edit", { target: worker[1], summary: worker[1]! });
        await new Promise((resolve) => {
          setTimeout(resolve, 30_000).unref();
        });
      }
      await call("create_exploration", { nodeId: "card", brief: "Options", names: ["Compact"] });
      await call("report_result", { summary: "The cockpit will implement it." });
    }));
    await requests.send({ message: "Show me one option", scope: "card", kind: "explore", count: 1 });
    await idle(12_000);
    expect(variations.open("card")[0]?.status).toBe("candidate");
    expect(requests.state().running).toBe(false);
    expect(requests.state().messages.at(-1)?.text).toBe("A: Compact is ready.");
  }, 15_000);

  it("asks the agent to correct out-of-scope files before finishing", async () => {
    start(fakeAgent(async (tools, prompt) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      const correction = prompt.match(/open_workspace with target ([^\s.]+)/);
      if (prompt.includes("one correction chance") && correction) {
        const opened = (await call("open_workspace", { target: correction[1] })) as { path: string };
        fs.rmSync(path.join(opened.path, "other.tsx"), { force: true });
        const finished = (await call("finish_edit", { target: correction[1], summary: "Keep the change in scope" })) as { outOfScope: string[] };
        expect(finished.outOfScope).toEqual([]);
        return;
      }
      const worker = prompt.match(/Implement only variation (\S+)/);
      if (worker) {
        const opened = (await call("open_workspace", { target: worker[1] })) as { path: string };
        fs.writeFileSync(path.join(opened.path, "card.tsx"), "Compact\n");
        fs.writeFileSync(path.join(opened.path, "other.tsx"), "leak\n");
        const finished = (await call("finish_edit", { target: worker[1], summary: "Compact" })) as { outOfScope: string[] };
        expect(finished.outOfScope).toEqual(["other.tsx"]);
        return;
      }
      await call("create_exploration", { nodeId: "card", brief: "Options", names: ["Compact"] });
      await call("report_result", { summary: "One option is ready." });
    }));
    await requests.send({ message: "Show me one option", scope: "card", kind: "explore", count: 1 });
    await idle();
    expect(variations.open("card")[0]?.status).toBe("candidate");
    expect(variations.open("card")[0]?.outOfScope).toEqual([]);
    expect(requests.state().messages.at(-1)?.text).toBe("A: Compact is ready.");
  });

  it("tells the designer when out-of-scope files remain after correction", async () => {
    start(fakeAgent(async (tools, prompt) => {
      const call = (name: string, args: Record<string, unknown> = {}) => tools.find((t) => t.name === name)!.execute(args);
      if (prompt.includes("one correction chance")) return;
      const worker = prompt.match(/Implement only variation (\S+)/);
      if (worker) {
        const opened = (await call("open_workspace", { target: worker[1] })) as { path: string };
        fs.writeFileSync(path.join(opened.path, "card.tsx"), "Compact\n");
        fs.writeFileSync(path.join(opened.path, "other.tsx"), "leak\n");
        await call("finish_edit", { target: worker[1], summary: "Compact" });
        return;
      }
      await call("create_exploration", { nodeId: "card", brief: "Options", names: ["Compact"] });
      await call("report_result", { summary: "One option is ready." });
    }));
    await requests.send({ message: "Show me one option", scope: "card", kind: "explore", count: 1 });
    await idle();
    expect(variations.open("card")[0]?.outOfScope).toEqual(["other.tsx"]);
  });

  it("refuses to choose unless the request asked", async () => {
    const { variations: created } = variations.createExploration("card", "x", [{ name: "One" }]);
    const dirEdit = variations.openEdit(created[0]!.id);
    fs.writeFileSync(path.join(dirEdit, "card.tsx"), "one\n");
    variations.finishEdit(created[0]!.id, "One");
    start(fakeAgent(async (tools) => {
      const choose = tools.find((t) => t.name === "choose_variation")!;
      await expect(choose.execute({ id: created[0]!.id })).rejects.toThrow(/asked/);
    }));
    await requests.send({ message: "Make it smaller", scope: "card" });
    await idle();
    expect(variations.variation(created[0]!.id).status).toBe("candidate");
  });

  it("refuses to archive unless the request asked", async () => {
    const { variations: created } = variations.createExploration("card", "x", [{ name: "One" }]);
    const dirEdit = variations.openEdit(created[0]!.id);
    fs.writeFileSync(path.join(dirEdit, "card.tsx"), "one\n");
    variations.finishEdit(created[0]!.id, "One");
    start(fakeAgent(async (tools) => {
      const archive = tools.find((t) => t.name === "archive_variation")!;
      await expect(archive.execute({ id: created[0]!.id })).rejects.toThrow(/asked/);
    }));
    await requests.send({ message: "Make it smaller", scope: "card" });
    await idle();
    expect(variations.variation(created[0]!.id).status).toBe("candidate");
  });

  it("queues a further request and starts it after the current one finishes", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prompts: string[] = [];
    const session = (): AgentSession => ({
      id: "agent-1",
      async send(prompt) {
        prompts.push(prompt);
        if (prompts.length === 1) await gate;
        return { status: "finished", message: "Done." };
      },
      async cancel() {
        release();
      },
      async dispose() {},
    });
    start({ id: "test", label: "Test", start: async () => session(), resume: async () => session() });
    await requests.send({ message: "Make the card clearer", scope: "card" });
    await requests.send({ message: "Make the card quieter", scope: "card" });
    expect(requests.state().running).toBe(true);
    expect(requests.state().queued?.map((item) => item.message)).toEqual(["Make the card quieter"]);
    expect(requests.state().queued?.[0]?.scope).toBe("Card");
    release();
    await idle();
    expect(prompts.some((prompt) => prompt.includes("Make the card quieter"))).toBe(true);
    expect(requests.state().queued).toEqual([]);
    expect(requests.state().messages.filter((message) => message.role === "user").map((message) => message.text)).toEqual(["Make the card clearer", "Make the card quieter"]);
  });

  it("keeps queued requests paused after stop until they are continued", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let cancelled = false;
    const prompts: string[] = [];
    const session = (): AgentSession => ({
      id: "agent-1",
      async send(prompt) {
        prompts.push(prompt);
        if (prompts.length === 1) await gate;
        return cancelled ? { status: "cancelled" } : { status: "finished", message: "Done." };
      },
      async cancel() {
        cancelled = true;
        release();
      },
      async dispose() {},
    });
    start({ id: "test", label: "Test", start: async () => session(), resume: async () => session() });
    await requests.send({ message: "Make the card clearer", scope: "card" });
    await requests.send({ message: "Make the card quieter", scope: "card" });
    await requests.stop();
    await idle();
    expect(requests.state().paused).toBe(true);
    expect(requests.state().queued?.map((item) => item.message)).toEqual(["Make the card quieter"]);
    expect(prompts).toHaveLength(1);
    requests.continueQueue();
    await idle();
    expect(prompts.some((prompt) => prompt.includes("Make the card quieter"))).toBe(true);
    expect(requests.state().queued).toEqual([]);
  });

  it("restores queued requests paused after a restart", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let cancelled = false;
    const session = (): AgentSession => ({
      id: "agent-1",
      async send() {
        await gate;
        return cancelled ? { status: "cancelled" } : { status: "finished", message: "Done." };
      },
      async cancel() {
        cancelled = true;
        release();
      },
      async dispose() {},
    });
    start({ id: "test", label: "Test", start: async () => session(), resume: async () => session() });
    await requests.send({ message: "Make the card clearer", scope: "card" });
    await requests.send({ message: "Make the card quieter", scope: "card" });
    const queuedId = requests.state().queued![0]!.id;
    requests.unqueue(queuedId);
    await requests.send({ message: "Make the card smaller", scope: "card" });
    await requests.stop();
    await idle();
    store.close();
    store = new Store(path.join(repo.gitDir, "cockpit"));
    start({ id: "test", label: "Test", start: async () => session(), resume: async () => session() });
    expect(requests.state().paused).toBe(true);
    expect(requests.state().queued?.map((item) => item.message)).toEqual(["Make the card smaller"]);
  });

  it("explains when the API key is missing", async () => {
    requests = new RequestService(host(), store, () => variations.line.id, {
      ...fakeAgent(async () => {}),
      ready: () => ({ unavailable: "Add a Grok Build API key as CURSOR_API_KEY in the environment or a .env file, then restart the cockpit." }),
    }, root);
    expect(requests.state().unavailable).toMatch(/CURSOR_API_KEY/);
    await expect(requests.send({ message: "Hello" })).rejects.toThrow(/CURSOR_API_KEY/);
  });

  it("scopes a request to a design-system container", async () => {
    const { fallbackDesignSystemView } = await import("../src/core/design-system-types");
    let context: { scope: { kind: string; id: string; name: string }; designSystemScope?: { id: string } } | undefined;
    requests = new RequestService({ ...host(), designSystem: () => fallbackDesignSystemView() }, store, () => variations.line.id, fakeAgent(async (tools) => {
      context = (await tools.find((tool) => tool.name === "get_context")!.execute({})) as typeof context;
      await tools.find((tool) => tool.name === "report_result")!.execute({ summary: "Looked at motion." });
    }), root);
    await requests.send({ message: "Show the motion tokens", scope: "ds:foundations/motion" });
    await idle();
    expect(context?.scope).toMatchObject({ kind: "design-system", id: "ds:foundations/motion", name: "Design system › Foundations › Motion" });
    expect(context?.designSystemScope?.id).toBe("ds:foundations/motion");
  });
});
