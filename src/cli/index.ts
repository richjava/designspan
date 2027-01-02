import fs from "node:fs";
import path from "node:path";
import { openBrowser } from "../core/platform";
import { Command } from "commander";
import { DEFAULT_AGENT, resolveAgent } from "../agents/registry";
import { Cockpit } from "../core/cockpit";
import { initProject, readConfig, writeConfig } from "../core/config";
import { removeCockpit } from "../core/remove";
import { clearConnection, readConnection, writeConnection } from "../core/connection";
import { detectFramework, missingAppMessage } from "../frameworks/detect";
import { Repo } from "../git/repo";
import { startServer } from "../server";
import { serveCockpitStdio } from "../server/mcp";

function project(dir: string) {
  const projectDir = fs.realpathSync(path.resolve(dir));
  const found = detectFramework(projectDir);
  if (!found.adapter) {
    console.error(missingAppMessage(projectDir, found.detection.reason));
    process.exit(1);
  }
  return { projectDir, adapter: found.adapter };
}

function uiDir() {
  const here = import.meta.dirname;
  return [path.join(here, "ui"), path.resolve(here, "../../dist/ui")].find((d) => fs.existsSync(path.join(d, "index.html"))) ?? path.join(here, "ui");
}

async function remote(cwd: string) {
  const { projectDir } = project(cwd);
  const repo = new Repo(projectDir);
  const connection = readConnection(repo.gitDir);
  const headers = { authorization: `Bearer ${connection.mcpToken}`, "content-type": "application/json" };
  const base = `http://127.0.0.1:${connection.port}`;
  return {
    async list() {
      const res = await fetch(`${base}/api/ops`, { headers });
      const payload = await res.json() as { operations?: { name: string; description: string; parameters: Record<string, { type: "string" | "number" | "boolean" | "strings"; optional?: boolean; description?: string }> }[]; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "The cockpit is not reachable.");
      return payload.operations ?? [];
    },
    async call(name: string, args: Record<string, unknown>) {
      const res = await fetch(`${base}/api/ops`, { method: "POST", headers, body: JSON.stringify({ name, arguments: args }) });
      const payload = await res.json() as { result?: unknown; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "The operation failed.");
      return payload.result;
    },
  };
}

function parseArgs(json: string | undefined, pairs: string[]) {
  const args = json ? JSON.parse(json) as Record<string, unknown> : {};
  for (const pair of pairs) {
    const index = pair.indexOf("=");
    if (index < 1) throw new Error(`Use --arg name=value, not ${pair}.`);
    const key = pair.slice(0, index);
    const value = pair.slice(index + 1);
    args[key] = value.startsWith("[") || value.startsWith("{") ? JSON.parse(value) : value;
  }
  return args;
}

const program = new Command("designspan").description("Designspan: more design control over a real Next.js application");

program
  .command("remove")
  .description("Remove the cockpit from this project")
  .option("-C, --cwd <dir>", "Next.js app directory", process.cwd())
  .option("--force", "discard unapplied design-line changes")
  .action(async ({ cwd, force }) => {
    const projectDir = fs.realpathSync(path.resolve(cwd));
    await removeCockpit(projectDir, { force: Boolean(force) });
    console.log("Cockpit removed.");
  });

program
  .command("init")
  .description("Set up the cockpit in this project")
  .option("-C, --cwd <dir>", "Next.js app directory", process.cwd())
  .action(({ cwd }) => {
    const { projectDir, adapter } = project(cwd);
    const { created } = initProject(projectDir, adapter.id);
    console.log(created ? "Cockpit initialised in .cockpit/" : "Cockpit is already initialised.");
  });

program
  .command("start", { isDefault: true })
  .description("Start the cockpit")
  .option("-C, --cwd <dir>", "Next.js app directory", process.cwd())
  .option("-p, --port <port>", "port", "4517")
  .option("--agent <id>", "coding agent: grok-build, claude or codex")
  .option("--no-open", "do not open the browser")
  .action(async ({ cwd, port, open, agent }) => {
    const { projectDir, adapter } = project(cwd);
    const repo = new Repo(projectDir);
    repo.assertUsable();
    initProject(projectDir, adapter.id);
    const chosen = String(agent || process.env.COCKPIT_AGENT || readConfig(projectDir).agent || DEFAULT_AGENT);
    const coding = resolveAgent(chosen);
    if (agent || process.env.COCKPIT_AGENT) writeConfig(projectDir, { ...readConfig(projectDir), agent: coding.id });
    console.log("Preparing the design workspace…");
    const cockpit = new Cockpit(projectDir, adapter, coding);
    const server = await startServer({
      projectName: cockpit.name,
      loadArchitecture: () => cockpit.refresh(),
      previews: cockpit,
      design: cockpit,
      uiDir: uiDir(),
      port: Number(port),
    });
    cockpit.emit = server.emit;
    cockpit.watch();
    cockpit.startDiscovery();
    writeConnection(repo.gitDir, { port: server.port, mcpToken: server.mcpToken });
    console.log(`Designspan running at ${server.url}`);
    console.log("External agents can use MCP or designspan op.");
    if (open) openBrowser(server.url);
    let stopping = false;
    const stop = async () => {
      if (stopping) return;
      stopping = true;
      clearConnection(repo.gitDir);
      await server.close();
      await cockpit.close();
      process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });

program
  .command("op")
  .description("Call an agent operation on the running cockpit")
  .argument("<name>", "operation name")
  .option("-C, --cwd <dir>", "Next.js app directory", process.cwd())
  .option("--json <json>", "operation arguments as JSON")
  .option("--arg <pair>", "operation argument as name=value", (value: string, previous: string[] = []) => [...previous, value])
  .action(async (name, { cwd, json, arg }) => {
    const result = await (await remote(cwd)).call(name, parseArgs(json, arg ?? []));
    console.log(JSON.stringify(result, null, 2));
  });

program
  .command("mcp")
  .description("Serve the agent contract over MCP on stdin and stdout")
  .option("-C, --cwd <dir>", "Next.js app directory", process.cwd())
  .action(async ({ cwd }) => {
    const client = await remote(cwd);
    serveCockpitStdio((name, args) => client.call(name, args), await client.list());
  });

program.parseAsync().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
