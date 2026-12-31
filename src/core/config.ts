import fs from "node:fs";
import path from "node:path";
import { AGENT_INSTRUCTIONS } from "../agents/contract/instructions";
import type { ArchitectureMetadata } from "./architecture/types";

export interface ProjectConfig {
  version: 1;
  framework: string;
  agent?: string;
}

export const cockpitDir = (projectDir: string) => path.join(projectDir, ".cockpit");
export const PREVIOUS_AGENTS_POINTER = "This project uses the Architecture-Aware Design Cockpit. Read `.cockpit/AGENTS.md` before changing the design.";
export const AGENTS_POINTER = "This project uses Designspan. Read `.cockpit/AGENTS.md` before changing the design.";

export function initProject(projectDir: string, framework: string) {
  const dir = cockpitDir(projectDir);
  const file = path.join(dir, "config.json");
  const created = !fs.existsSync(file);
  fs.mkdirSync(path.join(dir, "previews"), { recursive: true });
  if (created) {
    const config: ProjectConfig = { version: 1, framework };
    fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
  }
  const meta = path.join(dir, "architecture.json");
  if (!fs.existsSync(meta)) fs.writeFileSync(meta, "{}\n");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), AGENT_INSTRUCTIONS);
  const agents = path.join(projectDir, "AGENTS.md");
  if (!fs.existsSync(agents)) fs.writeFileSync(agents, `${AGENTS_POINTER}\n`);
  else {
    const current = fs.readFileSync(agents, "utf8");
    if (current.includes(PREVIOUS_AGENTS_POINTER)) fs.writeFileSync(agents, current.replace(PREVIOUS_AGENTS_POINTER, AGENTS_POINTER));
    else if (!current.includes(".cockpit/AGENTS.md")) fs.writeFileSync(agents, `${current.replace(/\s*$/, "")}\n\n${AGENTS_POINTER}\n`);
  }
  return { created, config: readConfig(projectDir) };
}

export function readConfig(projectDir: string): ProjectConfig {
  return JSON.parse(fs.readFileSync(path.join(cockpitDir(projectDir), "config.json"), "utf8"));
}

export function writeConfig(projectDir: string, config: ProjectConfig) {
  fs.mkdirSync(cockpitDir(projectDir), { recursive: true });
  fs.writeFileSync(path.join(cockpitDir(projectDir), "config.json"), JSON.stringify(config, null, 2) + "\n");
}

export function readMetadata(projectDir: string): ArchitectureMetadata {
  const file = path.join(cockpitDir(projectDir), "architecture.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
}

export function writeMetadata(projectDir: string, metadata: ArchitectureMetadata) {
  fs.mkdirSync(cockpitDir(projectDir), { recursive: true });
  fs.writeFileSync(path.join(cockpitDir(projectDir), "architecture.json"), JSON.stringify(metadata, null, 2) + "\n");
}
