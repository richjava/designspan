import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function loadEnvFiles(projectDir: string) {
  const dirs = [...new Set([projectDir, process.cwd()])];
  for (const dir of dirs) {
    for (const name of [".env.local", ".env"]) {
      try {
        process.loadEnvFile(path.join(dir, name));
      } catch {}
    }
  }
}

export function readEnv(projectDir: string, names: string[]) {
  loadEnvFiles(projectDir);
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return "";
}

export function homeFile(...parts: string[]) {
  return path.join(os.homedir(), ...parts);
}

export function fileExists(file: string) {
  try {
    return fs.existsSync(file);
  } catch {
    return false;
  }
}
