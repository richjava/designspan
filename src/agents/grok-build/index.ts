import { Agent, CursorAgentError, tool, type SDKAgent } from "@cursor/sdk";
import { readEnv } from "../contract/env";
import { progressForTool } from "../contract/progress";
import { runTool, toolShape } from "../contract/schema";
import type { AgentAdapter, AgentEvent, AgentRunResult, AgentSession, AgentStartOptions, AgentTool } from "../contract/types";

export { progressForTool };

function customTools(tools: AgentTool[]) {
  return Object.fromEntries(
    tools.map((item) => [
      item.name,
      tool({
        description: item.description,
        inputSchema: toolShape(item.parameters),
        execute: async (args) => {
          const outcome = await runTool(item, args as Record<string, unknown>);
          if (!outcome.ok) return { isError: true, content: [{ type: "text" as const, text: outcome.message }] };
          return outcome.result;
        },
      }),
    ]),
  );
}

class GrokSession implements AgentSession {
  private run: Awaited<ReturnType<SDKAgent["send"]>> | null = null;

  constructor(readonly id: string, private agent: SDKAgent) {}

  async send(prompt: string, onEvent: (event: AgentEvent) => void): Promise<AgentRunResult> {
    const run = await this.agent.send(prompt);
    this.run = run;
    let text = "";
    try {
      for await (const event of run.stream()) {
        if (event.type === "assistant") {
          for (const block of event.message.content) if (block.type === "text" && block.text) {
            text += block.text;
            onEvent({ type: "text", text: block.text });
          }
        } else if (event.type === "tool_call" && event.status === "running") {
          onEvent({ type: "progress", text: progressForTool(event) });
        } else if (event.type === "status" && event.message) {
          onEvent({ type: "progress", text: event.message });
        }
      }
      const result = await run.wait();
      if (result.status === "cancelled") return { status: "cancelled" };
      if (result.status !== "finished") return { status: "error", message: result.error?.message ?? `The agent stopped with status ${result.status}.` };
      return { status: "finished", message: result.result || text.trim() || undefined };
    } catch (error) {
      if (error instanceof CursorAgentError) return { status: "error", message: error.message };
      throw error;
    } finally {
      this.run = null;
    }
  }

  async cancel() {
    if (this.run?.supports("cancel")) await this.run.cancel();
  }

  async dispose() {
    await this.agent[Symbol.asyncDispose]();
  }
}

async function open(id: string | null, options: AgentStartOptions) {
  const local = { cwd: options.cwd, customTools: customTools(options.tools) };
  const agent = id
    ? await Agent.resume(id, { apiKey: options.apiKey, model: { id: options.model ?? "auto" }, local })
    : await Agent.create({ apiKey: options.apiKey, model: { id: options.model ?? "auto" }, local, name: "Cockpit" });
  return new GrokSession(agent.agentId, agent);
}

export const grokBuild: AgentAdapter = {
  id: "grok-build",
  label: "Grok Build",
  ready(projectDir) {
    const apiKey = readApiKey(projectDir);
    if (apiKey) return { apiKey };
    return { unavailable: "Add a Grok Build API key as CURSOR_API_KEY in the environment, a .env file, or a .env.local file, then restart the cockpit." };
  },
  failedAuth(message) {
    if (/auth|api key|unauthorized|401/i.test(message)) return "The Grok Build API key was not accepted. Check CURSOR_API_KEY and restart the cockpit.";
  },
  start: (options) => open(null, options),
  resume: (id, options) => open(id, options),
};

export function readApiKey(projectDir: string) {
  return readEnv(projectDir, ["CURSOR_API_KEY"]);
}
