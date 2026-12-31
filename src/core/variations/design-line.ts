import { randomUUID } from "node:crypto";
import type { Repo } from "../../git/repo";
import type { DesignLine, Store } from "../state/store";

export function openDesignLine(repo: Repo, store: Store, branch = repo.assertUsable()): { line: DesignLine; warning?: string } {
  const head = repo.head();
  const snapshot = repo.snapshot(head);
  const existing = store.designLine(branch);

  let line: DesignLine;
  if (!existing || !repo.ref(existing.current)) {
    const id = existing?.id ?? randomUUID().slice(0, 8);
    line = { id, sourceBranch: branch, base: head, snapshot, current: snapshot };
    store.transaction(() => {
      line.revisionId = store.addRevision(id, snapshot, "Started", { boundary: true });
      store.saveDesignLine(line);
    });
  } else if (repo.tree(existing.snapshot) === repo.tree(snapshot) && existing.base === head) {
    line = existing;
    if (!line.revisionId) {
      line.revisionId = store.addRevision(line.id, line.current, "Started", { boundary: true });
      store.saveDesignLine(line);
    }
  } else {
    const merged = repo.merge(existing.snapshot, snapshot, existing.current);
    if (!merged) {
      if (!existing.revisionId) {
        existing.revisionId = store.addRevision(existing.id, existing.current, "Started", { boundary: true });
        store.saveDesignLine(existing);
      }
      return { line: existing, warning: "Changes made outside the cockpit conflict with the design. The cockpit is showing the earlier design." };
    }
    const current = merged === repo.tree(snapshot) ? snapshot : repo.commitTree(merged, snapshot, "Bring in outside changes");
    line = { ...existing, base: head, snapshot, current };
    store.transaction(() => {
      line.revisionId = store.addRevision(line.id, current, "Brought in outside changes", { previous: existing.revisionId, boundary: true });
      store.saveDesignLine(line);
    });
  }

  syncLineRefs(repo, line);
  return { line };
}

export function syncLineRefs(repo: Repo, line: DesignLine) {
  const prefix = `refs/cockpit/${line.id}`;
  repo.setRef(`${prefix}/base`, line.base);
  repo.setRef(`${prefix}/snapshot`, line.snapshot);
  repo.setRef(`${prefix}/design`, line.current);
}
