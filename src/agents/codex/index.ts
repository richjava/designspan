import { Codex, type Thread } from "@openai/codex-sdk";
import { fileExists, homeFile, readEnv } from "../contract/env";
import { progressForTool } from "../contract/progress";
import type { AgentAdapter, AgentEvent, AgentRunResult, AgentSession, AgentStartOptions } from "../contract/types";
import { startToolMcp, type ToolMcp } from "./mcp";

function threadOptions(options: AgentStartOptions) {
  return {
    workingDirectory: options.cwd,
    skipGitRepoCheck: true,
    sandboxMode: "workspace-write" as const,
    approvalPolicy: "never" as const,
    networkAccessEnabled: true,
    model: options.model,
  };
}

class CodexSession implements AgentSession {
  private abort: AbortController | null = null;
  private threadId: string;

  constructor(
    id: string,
    private thread: Thread,
    private mcp: ToolMcp,
  ) {
    this.threadId = id;
  }

  get id() {
    return this.thread.id ?? this.threadId;
  }

  async send(prompt: string, onEvent: (event: AgentEvent) => void): Promise<AgentRunResult> {
    this.abort = new AbortController();
    let text = "";
    try {
      const { events } = await this.thread.runStreamed(prompt, { signal: this.abort.signal });
      for await (const event of events) {
        if (event.type === "thread.started") this.threadId = event.thread_id;
        else if (event.type === "item.started" || event.type === "item.updated") {
          const item = event.item;
          if (item.type === "mcp_tool_call") onEvent({ type: "progress", text: progressForTool({ name: item.tool }) });
          else if (item.type === "tool_call") onEvent({ type: "progress", text: progressForTool({ name: item.tool }) });
          else if (item.type === "command_execution") onEvent({ type: "progress", text: "Running a command" });
          else if (item.type === "file_change") onEvent({ type: "progress", text: "Editing" });
        } else if (event.type === "item.completed" && event.item.type === "agent_message" && event.item.text) {
          text += event.item.text;
          onEvent({ type: "text", text: event.item.text });
        } else if (event.type === "turn.failed") {
          return { status: "error", message: event.error.message };
        } else if (event.type === "error") {
          return { status: "error", message: event.message };
        }
      }
      if (this.abort.signal.aborted) return { status: "cancelled" };
      if (this.thread.id) this.threadId = this.thread.id;
      return { status: "finished", message: text.trim() || undefined };
    } catch (error) {
      if (this.abort.signal.aborted) return { status: "cancelled" };
      return { status: "error", message: error instanceof Error ? error.message : String(error) };
    } finally {
      this.abort = null;
    }
  }

  async cancel() {
    this.abort?.abort();
  }

  async dispose() {
    await this.cancel();
    await this.mcp.close();
  }
}

async function open(id: string | null, options: AgentStartOptions) {
  const mcp = await startToolMcp(options.tools);
  try {
    const client = new Codex({
      apiKey: options.apiKey,
      config: {
        mcp_servers: {
          cockpit: {
            url: mcp.url,
            bearer_token_env_var: mcp.tokenEnv,
            required: true,
          },
        },
      },
    });
    const thread = id ? client.resumeThread(id, threadOptions(options)) : client.startThread(threadOptions(options));
    return new CodexSession(id ?? "", thread, mcp);
  } catch (error) {
    await mcp.close();
    throw error;
  }
}

export const codex: AgentAdapter = {
  id: "codex",
  label: "Codex",
  ready(projectDir) {
    const apiKey = readEnv(projectDir, ["CODEX_API_KEY", "OPENAI_API_KEY"]);
    if (apiKey || fileExists(homeFile(".codex", "auth.json"))) return { apiKey: apiKey || undefined };
    return { unavailable: "Sign in to Codex, or add CODEX_API_KEY or OPENAI_API_KEY in the environment, a .env file, or a .env.local file, then restart the cockpit." };
  },
  failedAuth(message) {
    if (/auth|api key|unauthorized|401|login/i.test(message)) return "Codex was not signed in. Check CODEX_API_KEY or sign in to Codex, then restart the cockpit.";
  },
  start: (options) => open(null, options),
  resume: (id, options) => open(id, options),
};
