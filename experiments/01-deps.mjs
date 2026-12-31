import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { makeHost, git, startDev, get } from "./lib.mjs";

const { dir, host } = makeHost("deps");
const nm = path.join(host, "node_modules");

async function trial(name, port, setup, extra = []) {
  const wt = path.join(dir, name, "app");
  fs.mkdirSync(path.dirname(wt), { recursive: true });
  git(host, "worktree", "add", "-q", "--detach", wt, "HEAD");
  const t0 = Date.now();
  setup(wt);
  const setupMs = Date.now() - t0;
  const bin = fs.existsSync(path.join(wt, "node_modules")) ? wt : path.dirname(wt);
  let srv;
  try {
    srv = await startDev(wt, port, extra, bin);
    const r = await get(srv.url + "/");
    console.log(JSON.stringify({ name, setupMs, startMs: srv.startedIn, status: r.status, firstMs: r.ms, ok: r.body.includes("Revenue") }));
    if (r.status !== 200) console.log(srv.log().slice(-800));
  } catch (e) {
    console.log(name, "FAILED", e.message, srv?.log().slice(-800));
  } finally { srv?.stop(); }
}

await trial("symlink", 4101, (wt) => fs.symlinkSync(nm, path.join(wt, "node_modules")));
await trial("symlink-webpack", 4102, (wt) => fs.symlinkSync(nm, path.join(wt, "node_modules")), ["--webpack"]);
await trial("clone", 4103, (wt) => execFileSync("cp", ["-cR", nm, path.join(wt, "node_modules")]));
await trial("parent", 4104, (wt) => fs.symlinkSync(nm, path.join(path.dirname(wt), "node_modules")));
