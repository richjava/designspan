import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { makeHost, git, startDev, get, sleep } from "./lib.mjs";

const { dir, host } = makeHost("switch");
const wt = path.join(dir, "render");
git(host, "worktree", "add", "-q", "--detach", wt, "HEAD");
execFileSync("cp", ["-cR", path.join(host, "node_modules"), path.join(wt, "node_modules")]);

const base = git(wt, "rev-parse", "HEAD");
const variants = [];
for (let i = 0; i < 4; i++) {
  git(wt, "checkout", "-q", "--detach", base);
  const f = path.join(wt, "components/stat-card.tsx");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('className="card"', `className="card variant-${i}"`));
  fs.appendFileSync(path.join(wt, "app/globals.css"), `\n.variant-${i} { padding: ${20 + i}px; }\n`);
  if (i === 3) {
    fs.writeFileSync(path.join(wt, "components/badge.tsx"), `export function Badge() { return <span>NEWBADGE</span>; }\n`);
    fs.writeFileSync(f, `import { Badge } from "./badge";\n` + fs.readFileSync(f, "utf8").replace("</div>\n  );", "<Badge /></div>\n  );"));
  }
  git(wt, "add", "-A");
  git(wt, "commit", "-qm", `v${i}`);
  variants.push(git(wt, "rev-parse", "HEAD"));
}
git(wt, "checkout", "-q", "--detach", base);
const s = await startDev(wt, 4130);
try {
  const first = await get(s.url + "/");
  console.log("cold", first.status, first.ms);
  for (const [i, v] of [...variants, base, variants[0]].entries()) {
    const idx = variants.indexOf(v);
    const t0 = Date.now();
    git(wt, "checkout", "-q", "--detach", v);
    let r, tries = 0;
    while (true) {
      tries++;
      r = await get(s.url + "/");
      const ok = idx < 0 ? !r.body.includes("variant-") : r.body.includes(`variant-${idx}`) && (idx !== 3 || r.body.includes("NEWBADGE"));
      if (ok || Date.now() - t0 > 15000) { console.log(JSON.stringify({ i, idx, ok, tries, ms: Date.now() - t0, status: r.status })); break; }
      await sleep(100);
    }
  }
} finally { s.stop(); }
