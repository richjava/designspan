import fs from "node:fs";
import path from "node:path";
import type { Repo } from "../git/repo";

const SKIP = new Set([".git", "node_modules", ".next", ".cockpit"]);

function ignored(filename: string | Buffer | null) {
  if (!filename) return false;
  return String(filename)
    .split(/[\\/]/)
    .some((part) => SKIP.has(part));
}

export function watchHost(repo: Repo, onChange: () => void, delay = 400) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const kick = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, delay);
  };
  const watchers: fs.FSWatcher[] = [];
  const add = (target: string, recursive = false) => {
    if (!fs.existsSync(target)) return;
    try {
      watchers.push(
        fs.watch(target, { recursive }, (_event, filename) => {
          if (target === repo.dir && ignored(filename)) return;
          kick();
        }),
      );
    } catch {
      // Watching is best-effort; a manual refresh still works.
    }
  };
  add(repo.dir, true);
  add(path.join(repo.gitDir, "HEAD"));
  add(path.join(repo.gitDir, "index"));
  add(path.join(repo.gitDir, "refs", "heads"), true);
  add(path.join(repo.gitDir, "packed-refs"));
  return () => {
    clearTimeout(timer);
    for (const watcher of watchers) watcher.close();
  };
}
