import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { makeHost, git, startDev, get } from "./lib.mjs";
const { dir, host } = makeHost("deps2");
const nm = path.join(host, "node_modules");
async function run(name, port, wt, deps = wt) {
  const s = await startDev(wt, port, [], deps);
  const r = await get(s.url + "/");
  console.log(name, r.status, r.ms, JSON.stringify(git(wt, "status", "--short")));
  if (r.status !== 200) console.log(s.log().slice(0, 600));
  s.stop();
}
// shared real parent node_modules
const pool = path.join(dir, "pool"); fs.mkdirSync(pool);
execFileSync("cp", ["-cR", nm, path.join(pool, "node_modules")]);
const a = path.join(pool, "a"); git(host, "worktree", "add", "-q", "--detach", a, "HEAD");
await run("parent-real", 4120, a, pool);
// turbopack root override with symlink
const b = path.join(dir, "b"); git(host, "worktree", "add", "-q", "--detach", b, "HEAD");
fs.symlinkSync(nm, path.join(b, "node_modules"));
fs.writeFileSync(path.join(b, "next.config.ts"), `export default { agentRules: false, experimental: { agentUpgrade: false }, turbopack: { root: ${JSON.stringify(dir)} } };\n`);
await run("symlink-root", 4121, b);
// clone with agent rules off
const c = path.join(dir, "c"); git(host, "worktree", "add", "-q", "--detach", c, "HEAD");
execFileSync("cp", ["-cR", nm, path.join(c, "node_modules")]);
fs.writeFileSync(path.join(c, "next.config.ts"), `export default { agentRules: false, experimental: { agentUpgrade: false } };\n`);
await run("clone-norules", 4122, c);
