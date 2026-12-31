import fs from "node:fs";
import path from "node:path";

export interface CockpitConnection {
  port: number;
  mcpToken: string;
}

export function connectionFile(gitDir: string) {
  return path.join(gitDir, "cockpit", "connection.json");
}

export function writeConnection(gitDir: string, connection: CockpitConnection) {
  const file = connectionFile(gitDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(connection) + "\n", { mode: 0o600 });
}

export function readConnection(gitDir: string): CockpitConnection {
  const file = connectionFile(gitDir);
  if (!fs.existsSync(file)) throw new Error("Start the cockpit first.");
  return JSON.parse(fs.readFileSync(file, "utf8")) as CockpitConnection;
}

export function clearConnection(gitDir: string) {
  fs.rmSync(connectionFile(gitDir), { force: true });
}
