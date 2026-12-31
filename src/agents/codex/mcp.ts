import { randomBytes } from "node:crypto";
import http from "node:http";
import { handleMcp } from "../../server/mcp";
import type { AgentTool } from "../contract/types";

export interface ToolMcp {
  url: string;
  token: string;
  tokenEnv: string;
  close(): Promise<void>;
}

function body(req: http.IncomingMessage) {
  return new Promise<unknown>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(chunk as Buffer));
    req.on("end", () => {
      if (!chunks.length) return resolve(undefined);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

export async function startToolMcp(tools: AgentTool[]): Promise<ToolMcp> {
  const token = randomBytes(24).toString("hex");
  const tokenEnv = `COCKPIT_MCP_${randomBytes(8).toString("hex")}`;
  process.env[tokenEnv] = token;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/mcp") {
      res.writeHead(404);
      res.end();
      return;
    }
    const auth = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
    if (auth !== token) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
    try {
      const parsed = req.method === "POST" || req.method === "DELETE" ? await body(req) : undefined;
      await handleMcp(req, res, tools, parsed);
    } catch (error) {
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
      }
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => resolve());
    server.on("error", reject);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    delete process.env[tokenEnv];
    throw new Error("The Codex tool server did not start.");
  }
  return {
    url: `http://127.0.0.1:${address.port}/mcp`,
    token,
    tokenEnv,
    close: () =>
      new Promise((resolve) => {
        delete process.env[tokenEnv];
        server.close(() => resolve());
      }),
  };
}
