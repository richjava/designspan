import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
import { scratch, git, startDev, get, sleep } from "./lib.mjs";
const src = process.argv[2], route = process.argv[3], file = process.argv[4];
const d = path.join(scratch, "real"); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
const app = path.join(d, "app");
execFileSync("git", ["clone", "-q", "--no-hardlinks", src, app]);
let t = Date.now(); execFileSync("cp", ["-cR", path.join(src, "node_modules"), path.join(app, "node_modules")]);
console.log("clone deps ms", Date.now() - t);
const base = git(app, "rev-parse", "HEAD");
const f = path.join(app, file);
fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/className="/, 'className="cockpitmark '));
git(app, "commit", "-qam", "v"); const v = git(app, "rev-parse", "HEAD"); git(app, "checkout", "-q", "--detach", base);
const s = await startDev(app, 4150);
try {
  const r = await get(s.url + route); console.log("cold", r.status, r.ms);
  if (r.status !== 200) console.log(s.log().slice(-1500));
  for (const [c, want] of [[v, true], [base, false], [v, true]]) {
    t = Date.now(); git(app, "checkout", "-q", "--detach", c); let n = 0, ok;
    do { n++; const x = await get(s.url + route); ok = x.body.includes("cockpitmark") === want; if (!ok) await sleep(100); } while (!ok && Date.now() - t < 20000);
    console.log({ want, ok, n, ms: Date.now() - t });
  }
  console.log("dirty:", JSON.stringify(git(app, "status", "--short")));
} finally { s.stop(); }
