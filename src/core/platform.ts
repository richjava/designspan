import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function cacheHome(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home = os.homedir()) {
  if (env.COCKPIT_CACHE_DIR) return env.COCKPIT_CACHE_DIR;
  if (platform === "win32") return path.join(env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "cockpit");
  if (platform === "darwin") return path.join(home, "Library", "Caches", "cockpit");
  return path.join(env.XDG_CACHE_HOME || path.join(home, ".cache"), "cockpit");
}

export function posixPath(file: string) {
  return file.replaceAll("\\", "/");
}

export function gitText(out: string) {
  return out.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

export function gitLines(out: string) {
  return gitText(out).split("\n").filter(Boolean);
}

export function canonicalPath(target: string) {
  const resolved = path.resolve(target);
  return fs.existsSync(resolved) ? fs.realpathSync(resolved) : resolved;
}

export function samePath(left: string, right: string, platform: NodeJS.Platform = process.platform) {
  const a = canonicalPath(left);
  const b = canonicalPath(right);
  return platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

export function isUnder(root: string, target: string, platform: NodeJS.Platform = process.platform) {
  const base = canonicalPath(root);
  const file = canonicalPath(target);
  const left = platform === "win32" ? base.toLowerCase() : base;
  const right = platform === "win32" ? file.toLowerCase() : file;
  return right === left || right.startsWith(left + path.sep);
}

export function insidePath(root: string, file: string) {
  const relative = path.relative(path.resolve(root), path.resolve(file));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function isLocalFile(root: string, file: string, platform: NodeJS.Platform = process.platform) {
  const name = posixPath(file);
  const base = posixPath(root);
  return platform === "win32" ? name.toLowerCase().startsWith(base.toLowerCase() + "/") : name.startsWith(base + "/");
}

export function cloneDirectory(from: string, to: string, platform: NodeJS.Platform = process.platform) {
  if (platform === "darwin") {
    execFileSync("cp", ["-cR", from, to]);
    return;
  }
  fs.cpSync(from, to, { recursive: true });
}

export function linkDirectory(from: string, to: string, platform: NodeJS.Platform = process.platform) {
  fs.symlinkSync(from, to, platform === "win32" ? "junction" : undefined);
}

export function linkOrCopyFile(from: string, to: string, platform: NodeJS.Platform = process.platform) {
  try {
    fs.symlinkSync(from, to);
  } catch (error) {
    if (platform !== "win32") throw error;
    fs.copyFileSync(from, to);
  }
}

export function installDependencies(cwd: string, platform: NodeJS.Platform = process.platform) {
  execFileSync("npm", ["install", "--no-audit", "--no-fund"], {
    cwd,
    stdio: "ignore",
    shell: platform === "win32",
    windowsHide: true,
  });
}

export function stopProcessTree(pid: number | undefined, platform: NodeJS.Platform = process.platform) {
  if (!pid) return;
  if (platform === "win32") {
    spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {}
  }
}

export function commandAvailable(command: string, platform: NodeJS.Platform = process.platform) {
  return spawnSync(platform === "win32" ? "where" : "which", [command], { stdio: "ignore", windowsHide: true }).status === 0;
}

export function launchDetached(command: string, args: string[], platform: NodeJS.Platform = process.platform) {
  if (platform === "win32" && command !== "cmd") {
    spawn("cmd", ["/d", "/c", command, ...args], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    return;
  }
  spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
}

export function openBrowser(url: string, platform: NodeJS.Platform = process.platform) {
  if (platform === "darwin") launchDetached("open", [url], platform);
  else if (platform === "win32") launchDetached("cmd", ["/c", "start", "", url], platform);
}

export function openPathCommand(file: string, platform: NodeJS.Platform = process.platform) {
  if (platform === "win32") return { command: "cmd", args: ["/c", "start", "", file] };
  return { command: "open", args: [file] };
}

export function gitHooksPath(hooks: string) {
  return posixPath(hooks);
}
