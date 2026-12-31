import { z } from "zod/v4";
import type { AgentTool } from "./types";

export function toolShape(parameters: AgentTool["parameters"]) {
  const shape: Record<string, z.ZodType> = {};
  for (const [name, field] of Object.entries(parameters)) {
    const base = field.type === "number" ? z.number() : field.type === "boolean" ? z.boolean() : field.type === "strings" ? z.array(z.string()) : z.string();
    shape[name] = field.optional ? base.optional() : base;
  }
  return shape;
}

export async function runTool(tool: AgentTool, args: Record<string, unknown>) {
  try {
    const result = await tool.execute(args);
    return { ok: true as const, result: result === undefined ? { ok: true } : JSON.parse(JSON.stringify(result)) };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : String(error) };
  }
}
