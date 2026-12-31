import { describe, expect, it } from "vitest";
import { progressForTool } from "../src/agents/contract/progress";
import { agentIds, resolveAgent } from "../src/agents/registry";
import { grokBuild } from "../src/agents/grok-build";
import { claude } from "../src/agents/claude";
import { startToolMcp } from "../src/agents/codex/mcp";
import { codex } from "../src/agents/codex";

describe("agent registry", () => {
  it("defaults to Grok Build and accepts the other adapters", () => {
    expect(resolveAgent().id).toBe("grok-build");
    expect(resolveAgent("grok").id).toBe("grok-build");
    expect(resolveAgent("claude-code").id).toBe("claude");
    expect(resolveAgent("codex").label).toBe("Codex");
    expect(agentIds()).toEqual(["grok-build", "claude", "codex"]);
    expect(() => resolveAgent("unknown")).toThrow(/grok-build, claude, codex/);
  });

  it("lets each adapter report whether it can start", () => {
    expect(grokBuild.ready).toBeTypeOf("function");
    expect(claude.ready).toBeTypeOf("function");
    expect(codex.ready).toBeTypeOf("function");
    const grok = grokBuild.ready!("/tmp");
    expect(Boolean(grok.apiKey || grok.unavailable)).toBe(true);
    if (grok.unavailable) expect(grok.unavailable).toMatch(/CURSOR_API_KEY/);
    const claudeReady = claude.ready!("/tmp");
    if (claudeReady.unavailable) expect(claudeReady.unavailable).toMatch(/Claude Code/);
    const codexReady = codex.ready!("/tmp");
    if (codexReady.unavailable) expect(codexReady.unavailable).toMatch(/Codex/);
  });

  it("names cockpit tools in progress for Claude and Codex", () => {
    expect(progressForTool({ name: "mcp__designspan__open_workspace" })).toBe("Opening a workspace");
    expect(progressForTool({ name: "finish_edit" })).toBe("Saving a revision");
    expect(progressForTool({ name: "Bash" })).toBe("Running a command");
  });

  it("exposes cockpit tools on the Codex loopback MCP server", async () => {
    const mcp = await startToolMcp([
      { name: "get_context", description: "Return context", parameters: {}, execute: async () => ({ ok: true }) },
    ]);
    try {
      expect((await fetch(mcp.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } } }) })).status).toBe(401);
      const headers = { authorization: `Bearer ${mcp.token}`, "content-type": "application/json", accept: "application/json, text/event-stream" };
      const started = await fetch(mcp.url, {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "0" } } }),
      });
      expect(started.status).toBe(200);
      const listed = await fetch(mcp.url, {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
      });
      expect(await listed.text()).toContain("get_context");
    } finally {
      await mcp.close();
    }
  });
});
