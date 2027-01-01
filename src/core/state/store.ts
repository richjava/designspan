import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { DecisionRecord, Exploration, Revision, StatusChange, Variation, VariationStatus } from "../variations/types";
import { parseNodeState } from "../variations/states";

function sqlite() {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    if (!String(warning).includes("SQLite is an experimental feature")) (emit as Function).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return process.getBuiltinModule("node:sqlite");
  } finally {
    process.emitWarning = emit;
  }
}

export interface DesignLine {
  id: string;
  sourceBranch: string;
  base: string;
  snapshot: string;
  current: string;
  revisionId?: number;
}

type Row = Record<string, any>;

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS design_lines (
     id TEXT PRIMARY KEY, source_branch TEXT NOT NULL UNIQUE,
     base TEXT NOT NULL, snapshot TEXT NOT NULL, current TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS revisions (
     id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL,
     commit_sha TEXT NOT NULL, summary TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `ALTER TABLE design_lines ADD COLUMN revision_id INTEGER;
   ALTER TABLE revisions ADD COLUMN previous INTEGER;
   ALTER TABLE revisions ADD COLUMN request_id TEXT;
   ALTER TABLE revisions ADD COLUMN effects TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE revisions ADD COLUMN boundary INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE revisions ADD COLUMN abandoned INTEGER NOT NULL DEFAULT 0;
   CREATE INDEX revisions_owner ON revisions (owner, previous);
   CREATE TABLE explorations (
     id TEXT PRIMARY KEY, line_id TEXT NOT NULL, node_id TEXT NOT NULL, brief TEXT NOT NULL,
     baseline TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   CREATE TABLE variations (
     id TEXT PRIMARY KEY, line_id TEXT NOT NULL, exploration_id TEXT NOT NULL, node_id TEXT NOT NULL,
     letter TEXT NOT NULL, name TEXT NOT NULL, brief TEXT NOT NULL, baseline TEXT NOT NULL,
     current TEXT NOT NULL, revision_id INTEGER NOT NULL, parent_id TEXT, status TEXT NOT NULL,
     reason TEXT, out_of_scope TEXT NOT NULL DEFAULT '[]', cleaned INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   CREATE TABLE decisions (
     id INTEGER PRIMARY KEY AUTOINCREMENT, variation_id TEXT NOT NULL, action TEXT NOT NULL,
     commit_sha TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   CREATE TABLE intents (id TEXT PRIMARY KEY, data TEXT NOT NULL);`,
  `CREATE TABLE chat (
     line_id TEXT PRIMARY KEY, agent_id TEXT, briefed INTEGER NOT NULL DEFAULT 0,
     messages TEXT NOT NULL DEFAULT '[]', question TEXT
   );`,
  `ALTER TABLE variations ADD COLUMN report TEXT;
   ALTER TABLE variations ADD COLUMN capture TEXT;
   CREATE TABLE decision_records (
     id TEXT PRIMARY KEY, exploration_id TEXT NOT NULL UNIQUE, line_id TEXT NOT NULL, node_id TEXT NOT NULL,
     brief TEXT NOT NULL, baseline TEXT NOT NULL, outcome TEXT NOT NULL, chosen_id TEXT,
     variations TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   );`,
  `ALTER TABLE variations ADD COLUMN design_system TEXT NOT NULL DEFAULT '[]';`,
  `ALTER TABLE chat ADD COLUMN queue TEXT NOT NULL DEFAULT '[]';`,
  `ALTER TABLE explorations ADD COLUMN state TEXT NOT NULL DEFAULT 'default';
   ALTER TABLE variations ADD COLUMN state TEXT NOT NULL DEFAULT 'default';`,
  `ALTER TABLE revisions ADD COLUMN node_id TEXT;`,
];

export class Store {
  private db: DatabaseSync;
  private depth = 0;

  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.db = new (sqlite().DatabaseSync)(path.join(dir, "state.db"));
    this.db.exec("PRAGMA journal_mode = WAL;");
    const version = (this.db.prepare("PRAGMA user_version").get() as Row).user_version as number;
    for (let v = version; v < MIGRATIONS.length; v++) {
      this.transaction(() => this.db.exec(`${MIGRATIONS[v]} PRAGMA user_version = ${v + 1};`));
    }
  }

  transaction<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.db.exec("BEGIN IMMEDIATE");
    this.depth++;
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    } finally {
      this.depth--;
    }
  }

  private run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args);
  }
  private get(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).get(...args) as Row | undefined;
  }
  private all(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args) as Row[];
  }

  designLine(branch: string): DesignLine | null {
    const row = this.get("SELECT * FROM design_lines WHERE source_branch = ?", branch);
    return row ? { id: row.id, sourceBranch: row.source_branch, base: row.base, snapshot: row.snapshot, current: row.current, revisionId: row.revision_id ?? undefined } : null;
  }

  designLineById(id: string): DesignLine | null {
    const row = this.get("SELECT source_branch FROM design_lines WHERE id = ?", id);
    return row ? this.designLine(row.source_branch) : null;
  }

  saveDesignLine(line: DesignLine) {
    this.run("INSERT OR REPLACE INTO design_lines (id, source_branch, base, snapshot, current, revision_id) VALUES (?, ?, ?, ?, ?, ?)", line.id, line.sourceBranch, line.base, line.snapshot, line.current, line.revisionId ?? null);
  }

  addRevision(owner: string, commit: string, summary: string, extra: { previous?: number | null; requestId?: string; effects?: StatusChange[]; boundary?: boolean; nodeId?: string | null } = {}) {
    const previous = extra.previous ?? null;
    if (previous !== null) this.run("UPDATE revisions SET abandoned = 1 WHERE owner = ? AND previous = ?", owner, previous);
    const res = this.run(
      "INSERT INTO revisions (owner, commit_sha, summary, previous, request_id, effects, boundary, node_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      owner, commit, summary, previous, extra.requestId ?? null, JSON.stringify(extra.effects ?? []), extra.boundary ? 1 : 0, extra.nodeId ?? null,
    );
    return Number(res.lastInsertRowid);
  }

  revision(id: number): Revision | null {
    const r = this.get("SELECT * FROM revisions WHERE id = ?", id);
    return r ? toRevision(r) : null;
  }

  nextRevision(id: number): Revision | null {
    const r = this.get("SELECT * FROM revisions WHERE previous = ? AND abandoned = 0 ORDER BY id DESC LIMIT 1", id);
    return r ? toRevision(r) : null;
  }

  revisions(owner: string): Revision[] {
    return this.all("SELECT * FROM revisions WHERE owner = ? ORDER BY id", owner).map(toRevision);
  }

  addExploration(e: Exploration) {
    this.run("INSERT INTO explorations (id, line_id, node_id, brief, baseline, state) VALUES (?, ?, ?, ?, ?, ?)", e.id, e.lineId, e.nodeId, e.brief, e.baseline, e.state);
  }

  exploration(id: string): Exploration | null {
    const r = this.get("SELECT * FROM explorations WHERE id = ?", id);
    return r ? { id: r.id, lineId: r.line_id, nodeId: r.node_id, brief: r.brief, baseline: r.baseline, state: parseNodeState(r.state) } : null;
  }

  explorations(lineId: string): Exploration[] {
    return this.all("SELECT * FROM explorations WHERE line_id = ? ORDER BY created_at, id", lineId).map((r) => ({
      id: r.id, lineId: r.line_id, nodeId: r.node_id, brief: r.brief, baseline: r.baseline, state: parseNodeState(r.state),
    }));
  }

  variation(id: string): Variation | null {
    const r = this.get("SELECT * FROM variations WHERE id = ?", id);
    return r ? toVariation(r) : null;
  }

  variations(lineId: string): Variation[] {
    return this.all("SELECT * FROM variations WHERE line_id = ? ORDER BY rowid", lineId).map(toVariation);
  }

  saveVariation(v: Variation) {
    this.run(
      `INSERT INTO variations (id, line_id, exploration_id, node_id, letter, name, brief, baseline, current, revision_id, parent_id, status, reason, report, capture, out_of_scope, design_system, cleaned, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET letter = excluded.letter, current = excluded.current, revision_id = excluded.revision_id, status = excluded.status,
       reason = excluded.reason, report = excluded.report, capture = excluded.capture, out_of_scope = excluded.out_of_scope, design_system = excluded.design_system, cleaned = excluded.cleaned, state = excluded.state`,
      v.id, v.lineId, v.explorationId, v.nodeId, v.letter, v.name, v.brief, v.baseline, v.current, v.revisionId, v.parentId, v.status, v.reason, v.report, v.capture, JSON.stringify(v.outOfScope), JSON.stringify(v.designSystem), v.cleaned ? 1 : 0, v.state,
    );
  }

  saveDecisionRecord(record: DecisionRecord) {
    this.run(
      `INSERT INTO decision_records (id, exploration_id, line_id, node_id, brief, baseline, outcome, chosen_id, variations)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET node_id = excluded.node_id, brief = excluded.brief, baseline = excluded.baseline,
       outcome = excluded.outcome, chosen_id = excluded.chosen_id, variations = excluded.variations`,
      record.id, record.explorationId, record.lineId, record.nodeId, record.brief, record.baseline, record.outcome, record.chosenId, JSON.stringify(record.variations),
    );
  }

  deleteDecisionRecord(explorationId: string) {
    this.run("DELETE FROM decision_records WHERE exploration_id = ?", explorationId);
  }

  decisionRecords(lineId: string): DecisionRecord[] {
    return this.all("SELECT * FROM decision_records WHERE line_id = ? ORDER BY created_at, id", lineId).map(toDecision);
  }

  decisionRecord(explorationId: string): DecisionRecord | null {
    const r = this.get("SELECT * FROM decision_records WHERE exploration_id = ?", explorationId);
    return r ? toDecision(r) : null;
  }

  recordDecision(variationId: string, action: string, commit: string) {
    this.run("INSERT INTO decisions (variation_id, action, commit_sha) VALUES (?, ?, ?)", variationId, action, commit);
  }

  decisions(variationId: string) {
    return this.all("SELECT action FROM decisions WHERE variation_id = ? ORDER BY id", variationId).map((r) => r.action as string);
  }

  chat(lineId: string): { agentId: string | null; briefed: boolean; messages: unknown[]; question: unknown; queue: unknown[] } {
    const r = this.get("SELECT * FROM chat WHERE line_id = ?", lineId);
    return r ? { agentId: r.agent_id, briefed: !!r.briefed, messages: JSON.parse(r.messages), question: r.question ? JSON.parse(r.question) : null, queue: r.queue ? JSON.parse(r.queue) : [] } : { agentId: null, briefed: false, messages: [], question: null, queue: [] };
  }

  saveChat(lineId: string, chat: { agentId: string | null; briefed: boolean; messages: unknown[]; question: unknown; queue?: unknown[] }) {
    this.run("INSERT OR REPLACE INTO chat (line_id, agent_id, briefed, messages, question, queue) VALUES (?, ?, ?, ?, ?, ?)", lineId, chat.agentId, chat.briefed ? 1 : 0, JSON.stringify(chat.messages), chat.question ? JSON.stringify(chat.question) : null, JSON.stringify(chat.queue ?? []));
  }

  setIntent(id: string, data: unknown) {
    this.run("INSERT OR REPLACE INTO intents (id, data) VALUES (?, ?)", id, JSON.stringify(data));
  }

  intent<T>(id: string): T | null {
    const r = this.get("SELECT data FROM intents WHERE id = ?", id);
    return r ? JSON.parse(r.data) : null;
  }

  clearIntent(id: string) {
    this.run("DELETE FROM intents WHERE id = ?", id);
  }

  close() {
    this.db.close();
  }
}

function toRevision(r: Row): Revision {
  return { id: r.id, owner: r.owner, commit: r.commit_sha, summary: r.summary, previous: r.previous, requestId: r.request_id, effects: JSON.parse(r.effects), boundary: !!r.boundary, abandoned: !!r.abandoned, nodeId: r.node_id ?? null };
}

function toVariation(r: Row): Variation {
  return {
    id: r.id, lineId: r.line_id, explorationId: r.exploration_id, nodeId: r.node_id, letter: r.letter, name: r.name, brief: r.brief,
    baseline: r.baseline, current: r.current, revisionId: r.revision_id, parentId: r.parent_id, status: r.status as VariationStatus,
    reason: r.reason, report: r.report ?? null, capture: r.capture ?? null, outOfScope: JSON.parse(r.out_of_scope), designSystem: JSON.parse(r.design_system ?? "[]"), cleaned: !!r.cleaned, state: parseNodeState(r.state),
  };
}

function toDecision(r: Row): DecisionRecord {
  return {
    id: r.id, explorationId: r.exploration_id, lineId: r.line_id, nodeId: r.node_id, brief: r.brief, baseline: r.baseline,
    outcome: r.outcome, chosenId: r.chosen_id, variations: JSON.parse(r.variations),
  };
}
