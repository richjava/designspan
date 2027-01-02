import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: { cli: "src/cli/index.ts" },
    format: "esm",
    target: "node22",
    platform: "node",
    outDir: "dist",
    removeNodeProtocol: false,
    external: ["@cursor/sdk", "@anthropic-ai/claude-agent-sdk", "@openai/codex-sdk"],
    banner: { js: "#!/usr/bin/env node" },
  },
  {
    entry: { "site-transform": "src/core/site-scope/transform.ts" },
    format: "cjs",
    target: "node22",
    platform: "node",
    outDir: "dist",
    outExtension: () => ({ js: ".cjs" }),
    removeNodeProtocol: false,
    external: ["typescript"],
  },
]);
