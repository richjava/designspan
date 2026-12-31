import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");
export const scratch = path.join(root, ".scratch");
export const fixture = path.join(root, "fixtures/nextjs-app");

export function git(cwd, ...args) {
  return execFileSync("git", ["-c", "user.name=cockpit", "-c", "user.email=cockpit@local", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" },
  }).trim();
}

export function makeHost(name) {
  const dir = path.join(scratch, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const host = path.join(dir, "host");
  execFileSync("rsync", ["-a", "--exclude", ".next", "--exclude", "node_modules", fixture + "/", host + "/"]);
  execFileSync("cp", ["-cR", path.join(fixture, "node_modules"), path.join(host, "node_modules")]);
  git(host, "init", "-q", "-b", "main");
  git(host, "add", "-A");
  git(host, "commit", "-qm", "init");
  return { dir, host };
}

export async function startDev(cwd, port, extra = [], deps = cwd) {
  const t0 = Date.now();
  const child = spawn(process.execPath, [path.join(deps, "node_modules/next/dist/bin/next"), "dev", "-p", String(port), "-H", "127.0.0.1", ...extra], {
    cwd, detached: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const stop = () => { try { process.kill(-child.pid, "SIGKILL"); } catch {} };
  const url = `http://127.0.0.1:${port}`;
  while (Date.now() - t0 < 60000) {
    if (child.exitCode !== null) break;
    try { await fetch(url + "/_next/static/x"); break; } catch { await sleep(200); }
  }
  return { url, stop, log: () => log, startedIn: Date.now() - t0 };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url) {
  const t0 = Date.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  const body = await res.text();
  return { status: res.status, body, ms: Date.now() - t0 };
}
