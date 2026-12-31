import type { IncomingMessage, ServerResponse } from "node:http";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod/v4";
import type { AgentTool } from "../agents/contract/types";

export type OperationCall = (name: string, args: Record<string, unknown>) => Promise<unknown>;

function schema(parameters: AgentTool["parameters"]) {
  const shape: Record<string, z.ZodType> = {};
  for (const [name, field] of Object.entries(parameters)) {
    const base = field.type === "number" ? z.number() : field.type === "boolean" ? z.boolean() : field.type === "strings" ? z.array(z.string()) : z.string();
    shape[name] = field.optional ? base.optional() : base;
  }
  return z.object(shape);
}

function toolResult(result: unknown) {
  const structured = result && typeof result === "object" && !Array.isArray(result) ? (result as Record<string, unknown>) : { value: result };
  return { content: [{ type: "text" as const, text: JSON.stringify(result ?? { ok: true }) }], structuredContent: structured };
}

function toolError(error: unknown) {
  return { isError: true as const, content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }] };
}

export function createCockpitMcp(tools: AgentTool[]) {
  const server = new McpServer({ name: "designspan", version: "0.0.0" });
  for (const item of tools) {
    server.registerTool(item.name, { description: item.description, inputSchema: schema(item.parameters) }, async (args) => {
      try {
        return toolResult(await item.execute((args ?? {}) as Record<string, unknown>));
      } catch (error) {
        return toolError(error);
      }
    });
  }
  return server;
}

export function createRemoteMcp(call: OperationCall, tools: { name: string; description: string; parameters: AgentTool["parameters"] }[]) {
  const server = new McpServer({ name: "designspan", version: "0.0.0" });
  for (const item of tools) {
    server.registerTool(item.name, { description: item.description, inputSchema: schema(item.parameters) }, async (args) => {
      try {
        return toolResult(await call(item.name, (args ?? {}) as Record<string, unknown>));
      } catch (error) {
        return toolError(error);
      }
    });
  }
  return server;
}

export async function handleMcp(req: IncomingMessage, res: ServerResponse, tools: AgentTool[], parsedBody?: unknown) {
  const server = createCockpitMcp(tools);
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await transport.handleRequest(req, res, parsedBody);
}

export function serveCockpitStdio(call: OperationCall, tools: { name: string; description: string; parameters: AgentTool["parameters"] }[]) {
  return serveStdio(() => createRemoteMcp(call, tools));
}
