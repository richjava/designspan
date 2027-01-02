import type { ChatQuestion, ChatState } from "../../agents/contract/types";
import type { ArchitectureModel } from "../architecture/types";
import type { DesignSystemView } from "../design-system-types";
import type { PreviewState } from "../previews/types";
import type { VariationService } from "../variations/service";
import type { ExplorationConstraints } from "./constraints";
import type { NodeState } from "../variations/states";

export interface ScopeInfo {
  id: string | null;
  kind: "application" | "node" | "variation" | "design-system";
  nodeId: string | null;
  variationId: string | null;
  name: string;
  source?: { file: string; line: number };
  parent?: string;
  otherUsages?: { id: string; name: string; path: string }[];
  path?: string;
  files?: string[];
  items?: { id: string; label: string; kind: string }[];
}

export interface ActiveRequest {
  id: string;
  message: string;
  kind?: string;
  count?: number;
  constraints?: ExplorationConstraints;
  state?: NodeState;
  scope: ScopeInfo;
  opened: Set<string>;
  edited: Set<string>;
  created: string[];
  misses: Map<string, string[]>;
  corrected: Set<string>;
  designFrom?: string;
  designNodeId?: string | null;
}

export interface RequestHost {
  name: string;
  framework: string;
  projectDir: string;
  model(): ArchitectureModel;
  designSystem?(): DesignSystemView;
  variations: VariationService;
  designWorkspace(): string;
  workspaceRoot(): string;
  previewState(id: string): PreviewState | undefined;
  renderPreview(id: string, refresh: boolean): Promise<PreviewState>;
  imagePath(name: string): string | null;
  reload(): void;
  progress(text: string): void;
  ask(question: ChatQuestion): void;
  report(result: { summary: string; scope?: string; detail?: string }): void;
  focus(id: string): void;
}

export type { ChatState };
