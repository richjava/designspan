import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert";
import { scratch } from "./lib.mjs";

function repo(name) {
  const d = path.join(scratch, "apply-" + name);
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
  const g = (args, env = {}) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: d, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", ...env } }).trim();
  const w = (f, s) => fs.writeFileSync(path.join(d, f), s);
  const r = (f) => fs.readFileSync(path.join(d, f), "utf8");
  g(["init", "-q", "-b", "main"]);
  w("a.txt", "a1\na2\na3\na4\na5\n"); w("b.txt", "b1\nb2\n"); w("c.txt", "c1\n");
  g(["add", "-A"]); g(["commit", "-qm", "init"]);
  return { d, g, w, r };
}

function snapshot({ g, d }, parent) {
  const idx = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "idx-")), "index");
  const env = { GIT_INDEX_FILE: idx };
  g(["read-tree", "HEAD"], env);
  g(["add", "-A"], env);
  const tree = g(["write-tree"], env);
  return g(["commit-tree", tree, "-p", parent, "-m", "snapshot"]);
}
function indexCommit({ g }, parent) {
  return g(["commit-tree", g(["write-tree"]), "-p", parent, "-m", "index"]);
}
function edit({ g }, from, file, content) {
  const idx = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "idx-")), "index");
  const env = { GIT_INDEX_FILE: idx };
  g(["read-tree", from], env);
  const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: g.cwd, input: content, encoding: "utf8" }).trim();
  g(["update-index", "--add", "--cacheinfo", `100644,${blob},${file}`], env);
  return g(["commit-tree", g(["write-tree"], env), "-p", from, "-m", "rev"]);
}
function merge({ g }, base, ours, theirs) {
  // rebase-style 3-way: apply base->theirs onto ours
  const o = g(["commit-tree", g(["rev-parse", ours + "^{tree}"]), "-p", base, "-m", "o"]);
  const t = g(["commit-tree", g(["rev-parse", theirs + "^{tree}"]), "-p", base, "-m", "t"]);
  try { return { tree: g(["merge-tree", "--write-tree", o, t]).split("\n")[0] }; }
  catch (e) { return { conflict: e.stdout }; }
}
function apply(R, snap, design) {
  const { g } = R;
  const head = g(["rev-parse", "HEAD"]);
  const wt = snapshot(R, head), ix = indexCommit(R, head);
  const c = merge(R, snap, head, design), w = merge(R, snap, wt, design), i = merge(R, snap, ix, design);
  if (c.conflict || w.conflict || i.conflict) return { ok: false, where: c.conflict ? "commit" : "worktree" };
  const commit = g(["commit-tree", c.tree, "-p", head, "-m", "design"]);
  // move worktree from current state to new state
  g(["read-tree", g(["rev-parse", wt + "^{tree}"])]);
  g(["update-index", "-q", "--refresh"]);
  g(["read-tree", "-m", "-u", g(["rev-parse", wt + "^{tree}"]), w.tree]);
  g(["read-tree", i.tree]);
  g(["update-ref", "HEAD", commit, head]);
  g(["update-index", "-q", "--refresh"]);
  return { ok: true };
}
const mk = (n) => { const R = repo(n); R.g.cwd = R.d; return R; };

// 1 clean
{ const R = mk("clean"); const h = R.g(["rev-parse", "HEAD"]); const s = snapshot(R, h);
  const d = edit(R, s, "b.txt", "B1\nb2\n"); assert(apply(R, s, d).ok);
  assert.equal(R.g(["status", "--porcelain"]), ""); assert.equal(R.r("b.txt"), "B1\nb2\n"); console.log("clean ok"); }

// 2 dirty unrelated: staged, unstaged, untracked
{ const R = mk("dirty"); const h = R.g(["rev-parse", "HEAD"]);
  R.w("c.txt", "c-staged\n"); R.g(["add", "c.txt"]); R.w("a.txt", "A1\na2\na3\na4\na5\n"); R.w("new.txt", "n\n");
  const before = R.g(["status", "--porcelain"]);
  const s = snapshot(R, h); assert.equal(R.g(["status", "--porcelain"]), before);
  const d = edit(R, s, "b.txt", "B1\nb2\n"); assert(apply(R, s, d).ok);
  assert.equal(R.g(["diff", "--name-only", h, "HEAD"]), "b.txt");
  assert.equal(R.g(["status", "--porcelain"]), before);
  assert.equal(R.r("a.txt"), "A1\na2\na3\na4\na5\n"); console.log("dirty unrelated ok"); }

// 3 same file, different lines
{ const R = mk("samefile"); const h = R.g(["rev-parse", "HEAD"]);
  R.w("a.txt", "A1\na2\na3\na4\na5\n"); const s = snapshot(R, h);
  const d = edit(R, s, "a.txt", "A1\na2\na3\na4\nA5\n"); assert(apply(R, s, d).ok);
  assert.equal(R.g(["show", "HEAD:a.txt"]), "a1\na2\na3\na4\nA5");
  assert.equal(R.r("a.txt"), "A1\na2\na3\na4\nA5\n"); console.log("same file separate lines ok"); }

// 4 overlap
{ const R = mk("overlap"); const h = R.g(["rev-parse", "HEAD"]);
  R.w("a.txt", "A1\na2\na3\na4\na5\n"); const s = snapshot(R, h);
  const d = edit(R, s, "a.txt", "AA1\na2\na3\na4\na5\n"); const res = apply(R, s, d);
  assert(!res.ok); assert.equal(R.g(["rev-parse", "HEAD"]), h); console.log("overlap detected:", res.where); }

// 5 source moved on
{ const R = mk("moved"); const h = R.g(["rev-parse", "HEAD"]); const s = snapshot(R, h);
  const d = edit(R, s, "b.txt", "B1\nb2\n");
  R.w("c.txt", "c2\n"); R.g(["commit", "-qam", "other"]); assert(apply(R, s, d).ok);
  assert.equal(R.r("c.txt"), "c2\n"); assert.equal(R.r("b.txt"), "B1\nb2\n"); console.log("moved source ok"); }
