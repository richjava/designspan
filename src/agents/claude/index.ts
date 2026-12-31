import { randomUUID } from "node:crypto";
import { createSdkMcpServer, query, tool, type Query } from "@anthropic-ai/claude-agent-sdk";
import { fileExists, homeFile, readEnv } from "../contract/env";
import { progressForTool } from "../contract/progress";
import { runTool, toolShape } from "../contract/schema";
import type { AgentAdapter, AgentEvent, AgentRunResult, AgentSession, AgentStartOptions, AgentTool } from "../contract/types";

const SERVER = "designspan";

function mcpServer(tools: AgentTool[]) {
  return createSdkMcpServer({
    name: SERVER,
    alwaysLoad: true,
    tools: tools.map((item) =>
      tool(item.name, item.description, toolShape(item.parameters), async (args) => {
        const outcome = await runTool(item, (args ?? {}) as Record<string, unknown>);
        if (!outcome.ok) return { isError: true, content: [{ type: "text" as const, text: outcome.message }] };
        return { content: [{ type: "text" as const, text: JSON.stringify(outcome.result) }] };
      }, { alwaysLoad: true }),
    ),
  });
}

function claudeEnv(apiKey?: string) {
  if (!apiKey) return undefined;
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
  env.ANTHROPIC_API_KEY = apiKey;
  return env;
}

class ClaudeSession implements AgentSession {
  private query: Query | null = null;
  private abort: AbortController | null = null;

  constructor(public id: string, private options: AgentStartOptions, private resume: boolean) {}

  async send(prompt: string, onEvent: (event: AgentEvent) => void): Promise<AgentRunResult> {
    this.abort = new AbortController();
    const run = query({
      prompt,
      options: {
        cwd: this.options.cwd,
        resume: this.resume ? this.id : undefined,
        sessionId: this.resume ? undefined : this.id,
        abortController: this.abort,
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
        mcpServers: { [SERVER]: mcpServer(this.options.tools) },
        allowedTools: [...this.options.tools.map((item) => `mcp__${SERVER}__${item.name}`), "Read", "Edit", "Write", "Glob", "Grep", "Bash"],
        settingSources: ["project"],
        model: this.options.model,
        env: claudeEnv(this.options.apiKey),
      },
    });
    this.query = run;
    this.resume = true;
    let text = "";
    try {
      for await (const message of run) {
        if (message.session_id) this.id = message.session_id;
        if (message.type === "assistant") {
          if (message.error) return { status: "error", message: message.error };
          for (const block of message.message.content) {
            if (block.type === "text" && block.text) {
              text += block.text;
              onEvent({ type: "text", text: block.text });
            } else if (block.type === "tool_use") {
              onEvent({ type: "progress", text: progressForTool({ name: block.name }) });
            }
          }
        } else if (message.type === "tool_progress") {
          onEvent({ type: "progress", text: progressForTool({ name: message.tool_name }) });
        } else if (message.type === "result") {
          if (this.abort.signal.aborted) return { status: "cancelled" };
          if (message.subtype !== "success" || message.is_error) {
            const detail = "errors" in message && message.errors.length ? message.errors.join(" ") : message.subtype === "success" ? message.result : `The agent stopped with status ${message.subtype}.`;
            return { status: "error", message: detail };
          }
          return { status: "finished", message: message.result || text.trim() || undefined };
        }
      }
      if (this.abort.signal.aborted) return { status: "cancelled" };
      return { status: "finished", message: text.trim() || undefined };
    } catch (error) {
      if (this.abort.signal.aborted) return { status: "cancelled" };
      return { status: "error", message: error instanceof Error ? error.message : String(error) };
    } finally {
      this.query = null;
      this.abort = null;
    }
  }

  async cancel() {
    this.abort?.abort();
    try {
      await this.query?.interrupt();
    } catch {}
  }

  async dispose() {
    await this.cancel();
  }
}

export const claude: AgentAdapter = {
  id: "claude",
  label: "Claude Code",
  ready(projectDir) {
    const apiKey = readEnv(projectDir, ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_AUTH_TOKEN"]);
    if (apiKey || fileExists(homeFile(".claude", ".credentials.json")) || fileExists(homeFile(".claude.json"))) return { apiKey: apiKey || undefined };
    return { unavailable: "Sign in to Claude Code, or add ANTHROPIC_API_KEY in the environment, a .env file, or a .env.local file, then restart the cockpit." };
  },
  failedAuth(message) {
    if (/auth|api key|unauthorized|401|login|oauth/i.test(message)) return "Claude Code was not signed in. Check ANTHROPIC_API_KEY or sign in to Claude Code, then restart the cockpit.";
  },
  start: async (options) => new ClaudeSession(randomUUID(), options, false),
  resume: async (id, options) => new ClaudeSession(id, options, true),
};
