import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function loadEnvFiles(projectDir: string) {
  for (const file of [path.join(projectDir, ".env"), path.join(process.cwd(), ".env")]) {
    try {
      process.loadEnvFile(file);
    } catch {}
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
