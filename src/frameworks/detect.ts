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
