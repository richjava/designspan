import { claude } from "./claude";
import { codex } from "./codex";
import type { AgentAdapter } from "./contract/types";
import { grokBuild } from "./grok-build";

export const DEFAULT_AGENT = "grok-build";

const adapters: Record<string, AgentAdapter> = {
  "grok-build": grokBuild,
  grok: grokBuild,
  claude,
  "claude-code": claude,
  codex,
};

export function agentIds() {
  return ["grok-build", "claude", "codex"];
}

export function resolveAgent(id?: string | null): AgentAdapter {
  const key = (id ?? DEFAULT_AGENT).trim().toLowerCase();
  const adapter = adapters[key];
  if (!adapter) throw new Error(`Unknown agent ${id}. Use ${agentIds().join(", ")}.`);
  return adapter;
}
