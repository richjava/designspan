import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import type { AgentAdapter } from "../src/agents/contract/types";
import { initProject } from "../src/core/config";
import { Cockpit } from "../src/core/cockpit";
import { linkDirectory } from "../src/core/platform";
import { DESIGN } from "../src/core/variations/service";
import { nextjs } from "../src/frameworks/nextjs";

const fixture = fs.realpathSync(path.resolve(import.meta.dirname, "../fixtures/nextjs-app"));
const dirs: string[] = [];
const agent: AgentAdapter = {
  id: "test",
  label: "Test",
  start: async () => {
    throw new Error("unused");
  },
  resume: async () => {
    throw new Error("unused");
  },
};

afterEach(async () => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  dirs.length = 0;
});

test("commit keeps the architecture when the applied tree matches", async () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-apply-")));
  dirs.push(tmp);
  const dir = path.join(tmp, "app");
  for (const name of fs.readdirSync(fixture)) {
    if (name === "node_modules" || name === ".next" || name === ".cockpit") continue;
    fs.cpSync(path.join(fixture, name), path.join(dir, name), { recursive: true });
  }
  if (fs.existsSync(path.join(fixture, "node_modules"))) linkDirectory(path.join(fixture, "node_modules"), path.join(dir, "node_modules"));
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "init");
  initProject(dir, "nextjs");
  git("add", "-A");
  git("commit", "-qm", "cockpit");

  let mounts = 0;
  const adapter = {
    ...nextjs,
    mountPreviews: (...args: Parameters<typeof nextjs.mountPreviews>) => {
      mounts++;
      return nextjs.mountPreviews(...args);
    },
  };
  const cockpit = new Cockpit(dir, adapter, agent);
  try {
    const revision = cockpit.variations.line.current;
    const appDir = cockpit.variations.openEdit(DESIGN);
    fs.writeFileSync(path.join(appDir, "app/page.tsx"), `${fs.readFileSync(path.join(appDir, "app/page.tsx"), "utf8")}\n`);
    cockpit.variations.finishEdit(DESIGN, "Tweak home");
    expect(cockpit.variations.line.current).not.toBe(revision);
    const shown = cockpit.model;
    const mounted = mounts;
    const result = await cockpit.action("apply", {});
    expect(result).toEqual(expect.objectContaining({ status: "applied" }));
    expect(cockpit.variations.line.current).not.toBe(revision);
    expect(cockpit.model).toBe(shown);
    expect(mounts).toBe(mounted);
    expect(cockpit.snapshot()).not.toHaveProperty("architecture");
    const after = cockpit.variations.line.current;
    cockpit.ingestExternal();
    expect(cockpit.variations.line.current).toBe(after);
    expect(cockpit.model).toBe(shown);
    expect(mounts).toBe(mounted);
    expect(git("log", "-1", "--pretty=%s").trim()).toMatch(/^Design:/);
  } finally {
    await cockpit.close();
  }
}, 30_000);
