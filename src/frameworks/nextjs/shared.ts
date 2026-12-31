import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { stopProcessTree } from "../../core/platform";
import type { DevServer } from "../types";

export const PREVIEW_DIR = "cockpit-preview";

export const HIDE_CHROME = `import { useEffect } from "react";
export function HideChrome() {
  useEffect(() => {
    const root = document.querySelector("[data-cockpit-preview]");
    if (!(root instanceof HTMLElement)) return;
    for (let n: HTMLElement | null = root; n && n !== document.body; n = n.parentElement) {
      const parent: HTMLElement | null = n.parentElement;
      if (!parent) break;
      for (const sib of Array.from(parent.children) as HTMLElement[]) if (sib !== n) sib.style.setProperty("display", "none", "important");
      parent.style.setProperty("display", "block", "important");
      parent.style.setProperty("padding", "0", "important");
      parent.style.setProperty("margin", "0", "important");
      parent.style.setProperty("min-height", "0", "important");
    }
  }, []);
  return null;
}
`;

export function firstDir(projectDir: string, names: string[]) {
  return names.map((d) => path.join(projectDir, d)).find((d) => fs.existsSync(d));
}

export function nextPackage(projectDir: string): { error: string } | { version: string } {
  const pkgPath = path.join(projectDir, "package.json");
  if (!fs.existsSync(pkgPath)) return { error: `No package.json found in ${projectDir}.` };
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const version = pkg.dependencies?.next ?? pkg.devDependencies?.next;
  if (!version) return { error: "This project does not use Next.js." };
  if (!fs.existsSync(path.join(projectDir, "tsconfig.json"))) return { error: "A TypeScript project with a tsconfig.json is required." };
  return { version: String(version) };
}

export function importPath(fromDir: string, workspace: string, file: string) {
  const rel = path.relative(fromDir, path.join(workspace, file)).split(path.sep).join("/").replace(/\.(tsx|jsx|ts|js)$/, "");
  return rel.startsWith(".") ? rel : `./${rel}`;
}

export function writeIfChanged(file: string, content: string) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}

function nextBin(workspace: string) {
  for (let dir = workspace; ; dir = path.dirname(dir)) {
    const bin = path.join(dir, "node_modules/next/dist/bin/next");
    if (fs.existsSync(bin)) return bin;
    if (dir === path.dirname(dir)) throw new Error("Next.js is not installed in this workspace.");
  }
}

export async function startNextDev(workspace: string, healthPath: string): Promise<DevServer> {
  const port = await freePort();
  const bin = nextBin(workspace);
  const child = spawn(process.execPath, [bin, "dev", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: workspace,
    detached: process.platform !== "win32",
    windowsHide: true,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", BROWSER: "none" },
  });
  let log = "";
  const keep = (d: Buffer) => (log = (log + d).slice(-4000));
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  const stop = () => stopProcessTree(child.pid);
  process.once("exit", stop);
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Next.js failed to start.\n${log}`);
    try {
      await fetch(`${url}${healthPath}`, { signal: AbortSignal.timeout(60_000) });
      return { url, stop };
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  stop();
  throw new Error(`Next.js did not start in time.\n${log}`);
}
