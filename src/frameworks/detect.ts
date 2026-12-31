import fs from "node:fs";
import path from "node:path";
import type { Detection, FrameworkAdapter } from "./types";
import { nextjs } from "./nextjs";
import { nextjsPages } from "./nextjs-pages";

export const adapters: FrameworkAdapter[] = [nextjs, nextjsPages];

export function detectFramework(projectDir: string): { adapter: FrameworkAdapter; detection: Extract<Detection, { supported: true }> } | { adapter?: undefined; detection: Extract<Detection, { supported: false }> } {
  const reasons: string[] = [];
  for (const adapter of adapters) {
    const detection = adapter.detect(projectDir);
    if (detection.supported) return { adapter, detection };
    reasons.push(detection.reason);
  }
  const reason = reasons.find((item) => item.startsWith("No package.json") || item.includes("does not use Next.js") || item.includes("tsconfig"))
    ?? "This project is not a supported Next.js App Router or Pages Router application.";
  return { detection: { supported: false, reason } };
}

function directories(dir: string) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules");
  } catch {
    return [];
  }
}

export function findNestedApps(projectDir: string) {
  const found: string[] = [];
  for (const entry of directories(projectDir)) {
    const child = path.join(projectDir, entry.name);
    if (detectFramework(child).adapter) {
      found.push(entry.name);
      continue;
    }
    for (const nested of directories(child)) {
      if (detectFramework(path.join(child, nested.name)).adapter) found.push(path.join(entry.name, nested.name));
    }
  }
  return found;
}

export function missingAppMessage(projectDir: string, reason: string) {
  const nested = findNestedApps(projectDir);
  const lines = [
    `No Next.js app was found in ${projectDir}.`,
    reason,
  ];
  if (nested.length === 1) {
    lines.push("A Next.js app was found in a subdirectory. Start Designspan with that path:", `  designspan -C ${nested[0]}`);
  } else if (nested.length > 1) {
    lines.push("Next.js apps were found in these subdirectories. Start Designspan with one path:", ...nested.map((app) => `  designspan -C ${app}`));
  } else {
    lines.push("If the Next.js app is in a subdirectory, pass its path with -C:", "  designspan -C path/to/app");
  }
  return lines.join("\n");
}
