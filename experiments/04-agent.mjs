import fs from "node:fs";
import path from "node:path";
import { Agent, tool } from "@cursor/sdk";
import { z } from "zod/v4";
import { makeHost, git, root } from "./lib.mjs";

const envFile = path.join(root, ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.CURSOR_API_KEY) {
  console.error("Set CURSOR_API_KEY to run this experiment.");
  process.exit(1);
}

const { dir, host } = makeHost("agent");
const pool = path.join(dir, "workspaces");
fs.mkdirSync(pool);
const ws = {};
for (const id of ["design", "variant-a", "variant-b"]) {
  ws[id] = path.join(pool, id);
  git(host, "worktree", "add", "-q", "--detach", ws[id], "HEAD");
}
const calls = [];
const agent = await Agent.create({
  apiKey: process.env.CURSOR_API_KEY,
  model: { id: "auto" },
  local: {
    cwd: pool,
    customTools: {
      open_workspace: tool({
        description: "Open the workspace for a design target and return its absolute path.",
        inputSchema: { target: z.enum(["design", "variant-a", "variant-b"]) },
        execute: ({ target }) => { calls.push(target); return { path: ws[target] }; },
      }),
    },
  },
});
try {
  const ask = async (target, text) => {
    const run = await agent.send(`You edit code only inside a workspace returned by the open_workspace tool. Call open_workspace for "${target}", then make this change there and nowhere else. Do not run git commands.\n\n${text}`);
    const res = await run.wait();
    console.log(target, res.status);
    for (const [id, p] of Object.entries(ws)) console.log("  ", id, JSON.stringify(git(p, "status", "--short")));
  };
  await ask("variant-a", "In components/stat-card.tsx, make the value text larger using an inline style.");
  await ask("variant-b", "In components/logo.tsx, change the text to 'Northwind Labs'.");
  console.log("open_workspace calls:", calls);
  console.log("host status:", JSON.stringify(git(host, "status", "--short")));
} finally {
  await agent[Symbol.asyncDispose]();
}
