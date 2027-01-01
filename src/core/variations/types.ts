import type { NodeState } from "./states";

export type VariationStatus = "building" | "candidate" | "failed" | "preferred" | "integrated" | "rejected" | "archived" | "discarded";

export const TRANSITIONS: Record<VariationStatus, VariationStatus[]> = {
  building: ["candidate", "failed"],
  failed: ["building", "discarded"],
  candidate: ["building", "preferred", "rejected", "archived", "discarded"],
  preferred: ["integrated", "candidate"],
  rejected: ["candidate", "discarded"],
  integrated: ["candidate"],
  archived: ["candidate", "discarded"],
  discarded: ["candidate"],
};

export const OPEN_STATUSES: VariationStatus[] = ["building", "candidate", "failed", "preferred"];

export interface Variation {
  id: string;
  lineId: string;
  explorationId: string;
  nodeId: string;
  letter: string;
  name: string;
  brief: string;
  baseline: string;
  current: string;
  revisionId: number;
  parentId: string | null;
  status: VariationStatus;
  reason: string | null;
  report: string | null;
  capture: string | null;
  outOfScope: string[];
  designSystem: string[];
  cleaned: boolean;
  state: NodeState;
}

export interface Exploration {
  id: string;
  lineId: string;
  nodeId: string;
  brief: string;
  baseline: string;
  state: NodeState;
}

export interface StatusChange {
  id: string;
  from: VariationStatus;
  to: VariationStatus;
}

export interface Revision {
  id: number;
  owner: string;
  commit: string;
  summary: string;
  previous: number | null;
  requestId: string | null;
  effects: StatusChange[];
  boundary: boolean;
  abandoned: boolean;
  nodeId: string | null;
}

export interface HistoryRevision {
  id: number;
  summary: string;
  current: boolean;
  abandoned: boolean;
}

export interface HistoryVariation {
  id: string;
  letter: string;
  name: string;
  capture?: string;
  revisionId: number;
}

export interface RevisionHistory {
  target: string;
  revisions: HistoryRevision[];
  discarded: HistoryVariation[];
  archived: HistoryVariation[];
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
}

export interface VariationView {
  id: string;
  nodeId: string;
  letter: string;
  name: string;
  brief: string;
  parentId: string | null;
  status: VariationStatus;
  reason?: string;
  outOfScope: string[];
  designSystem: string[];
  revision: string;
  history: HistoryState;
  state?: NodeState;
}

export interface DecisionVariation {
  id: string;
  letter: string;
  name: string;
  brief: string;
  status: VariationStatus;
  report?: string;
  capture?: string;
  commit: string;
}

export interface DecisionRecord {
  id: string;
  explorationId: string;
  lineId: string;
  nodeId: string;
  brief: string;
  baseline: string;
  outcome: string;
  chosenId: string | null;
  variations: DecisionVariation[];
}

export interface DesignState {
  branch: string;
  revision: string;
  pending: number;
  history: HistoryState;
  variations: VariationView[];
  decisions: DecisionRecord[];
  editing: string[];
}

export type ApplyResult =
  | { status: "applied"; branch: string; changes: number }
  | { status: "nothing" }
  | { status: "overlap"; files: string[] }
  | { status: "other-branch"; original: string; current: string }
  | { status: "conflict"; files: string[]; message: string }
  | { status: "failed"; message: string };

export interface ApplyOptions {
  includeUncommitted?: boolean;
  target?: "original" | "current";
}

export const variationKey = (id: string) => `variation:${id}`;
