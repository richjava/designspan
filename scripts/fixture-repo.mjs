import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "fixtures/nextjs-app");
const dest = path.join(root, ".scratch/fixture");
if (!fs.existsSync(path.join(dest, ".git"))) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
    fs.cpSync(path.join(src, name), path.join(dest, name), { recursive: true });
  }
  if (process.platform === "darwin") execFileSync("cp", ["-cR", path.join(src, "node_modules"), path.join(dest, "node_modules")]);
  else fs.cpSync(path.join(src, "node_modules"), path.join(dest, "node_modules"), { recursive: true });
  const git = (...args) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@localhost", ...args], { cwd: dest });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "Initial fixture");
}
console.log(dest);
