export type NodeType = "application" | "layout" | "page" | "component" | "element";

export interface SourceLocation {
  file: string;
  line: number;
}

export interface ComponentDefinition {
  id: string;
  exportName: string;
  source: SourceLocation;
  needsProps: boolean;
}

export interface ArchitectureNode {
  id: string;
  type: NodeType;
  name: string;
  parentId: string | null;
  children: string[];
  definition?: ComponentDefinition;
  route?: string;
  uncertain?: string;
}

export interface ArchitectureModel {
  rootId: string;
  nodes: Record<string, ArchitectureNode>;
  warnings: string[];
}

export interface ArchitectureMetadata {
  hide?: string[];
  include?: string[];
  rename?: Record<string, string>;
  routeParams?: Record<string, Record<string, string>>;
  confirm?: string[];
  reparent?: Record<string, string>;
}
