import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { makeHost, git, startDev, get } from "./lib.mjs";

const { dir, host } = makeHost("preview");
// harnesses committed on the design line
const pv = path.join(host, ".cockpit/previews");
fs.mkdirSync(pv, { recursive: true });
fs.writeFileSync(path.join(pv, "stat-card.tsx"), `import { StatCard } from "@/components/stat-card";
export default function Preview() { return <StatCard stat={{ label: "Fixture", value: "42", trend: "+1%" }} />; }\n`);
fs.writeFileSync(path.join(pv, "statistics.tsx"), `import { Statistics } from "@/components/statistics";
export default function Preview() { return <Statistics />; }\n`);
fs.writeFileSync(path.join(pv, "user-menu.tsx"), `import { UserMenu } from "@/components/user-menu";
export default function Preview() { return <UserMenu />; }\n`);
git(host, "add", "-A"); git(host, "commit", "-qm", "harnesses");

const wt = path.join(dir, "render");
git(host, "worktree", "add", "-q", "--detach", wt, "HEAD");
execFileSync("cp", ["-cR", path.join(host, "node_modules"), path.join(wt, "node_modules")]);
fs.appendFileSync(path.join(host, ".git/info/exclude"), "\napp/cockpit-preview/\n");
const route = path.join(wt, "app/cockpit-preview/[id]");
fs.mkdirSync(route, { recursive: true });
const ids = ["stat-card", "statistics", "user-menu"];
fs.writeFileSync(path.join(route, "page.tsx"), `
${ids.map((id, i) => `import P${i} from "@/.cockpit/previews/${id}";`).join("\n")}
const map: Record<string, any> = { ${ids.map((id, i) => `"${id}": P${i}`).join(", ")} };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const P = map[id];
  return (<div data-cockpit-preview={id}>
    <style>{"body > .shell > .sidebar{display:none} body > .shell{display:block} body > .shell > .main{padding:0}"}</style>
    <P />
  </div>);
}\n`);
console.log("status after mount:", JSON.stringify(git(wt, "status", "--short")));
const s = await startDev(wt, 4140);
try {
  for (const [id, needle] of [["stat-card", "Fixture"], ["statistics", "Revenue"], ["user-menu", "Jordan"]]) {
    const r = await get(`${s.url}/cockpit-preview/${id}`);
    console.log(id, r.status, r.ms, r.body.includes(needle));
    if (r.status !== 200) console.log(s.log().slice(-1000));
  }
} finally { s.stop(); }
// host production build with harnesses present
const out = execFileSync(process.execPath, [path.join(host, "node_modules/next/dist/bin/next"), "build"], { cwd: host, encoding: "utf8" });
console.log("host build ok; preview route in build:", out.includes("cockpit-preview"));
