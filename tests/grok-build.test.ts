import { describe, expect, it } from "vitest";
import { progressForTool } from "../src/agents/grok-build";

describe("Grok Build progress", () => {
  it("names cockpit tools instead of the raw mcp label", () => {
    expect(progressForTool({ name: "mcp", args: { toolName: "open_workspace" } })).toBe("Opening a workspace");
    expect(progressForTool({ name: "mcp", args: { name: "custom-user-tools/finish_edit" } })).toBe("Saving a revision");
    expect(progressForTool({ name: "mcp" })).toBe("Working");
    expect(progressForTool({ name: "read" })).toBe("Reading files");
  });
});
