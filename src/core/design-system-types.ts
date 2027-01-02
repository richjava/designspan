export const DS_PREFIX = "ds:";

export type DesignSystemKind = "root" | "foundations" | "library" | "group" | "token-set" | "icon-set" | "component";
export type DesignSystemSetup = "missing" | "skeleton" | "pending" | "ready";
export type TokenCategory = "color" | "typography" | "grid" | "spacing" | "corners" | "iconography" | "motion";

export interface DesignSystemTokenValue {
  name: string;
  value: string;
  category: TokenCategory;
  file: string;
  status: "ready" | "partial" | "unavailable";
}

export interface DesignSystemIcon {
  name: string;
  file: string;
  width?: number;
  height?: number;
  size?: string;
}

export interface DesignSystemContainerConfig {
  id: string;
  label: string;
  kind: DesignSystemKind;
  children?: DesignSystemContainerConfig[];
  files?: string[];
  tokens?: string[];
  source?: string;
  exportName?: string;
  specimen?: string;
}

export interface DesignSystemConfig {
  version: 1;
  setup: DesignSystemSetup;
  roots: DesignSystemContainerConfig[];
}

export interface DesignSystemContainer {
  id: string;
  path: string;
  label: string;
  kind: DesignSystemKind;
  files: string[];
  tokens: DesignSystemTokenValue[];
  icons: DesignSystemIcon[];
  children: DesignSystemContainer[];
  source?: string;
  exportName?: string;
  specimen?: string;
  empty: boolean;
  unused?: boolean;
}

export interface DesignSystemView {
  setup: DesignSystemSetup;
  roots: DesignSystemContainer[];
  tokens: DesignSystemTokenValue[];
  fileStamp: string;
}

export const FOUNDATION_DEFAULTS: { id: string; label: string; category: TokenCategory }[] = [
  { id: "foundations/color", label: "Colour", category: "color" },
  { id: "foundations/typography", label: "Typography", category: "typography" },
  { id: "foundations/grid", label: "Grid and layout", category: "grid" },
  { id: "foundations/spacing", label: "Spacing", category: "spacing" },
  { id: "foundations/corners", label: "Corners", category: "corners" },
  { id: "foundations/iconography", label: "Iconography", category: "iconography" },
  { id: "foundations/motion", label: "Motion", category: "motion" },
];

export const ICONOGRAPHY_CHILDREN = [
  { id: "foundations/iconography/tokens", label: "Tokens", kind: "token-set" as const },
  { id: "foundations/iconography/icons", label: "Icons", kind: "icon-set" as const },
];

export function defaultFoundationConfig(): DesignSystemContainerConfig[] {
  return FOUNDATION_DEFAULTS.map((item) =>
    item.id === "foundations/iconography"
      ? {
          id: item.id,
          label: item.label,
          kind: "group" as const,
          children: ICONOGRAPHY_CHILDREN.map((child) => ({ id: child.id, label: child.label, kind: child.kind, ...(child.kind === "token-set" ? { tokens: [] } : {}) })),
        }
      : { id: item.id, label: item.label, kind: "token-set" as const, tokens: [] },
  );
}

export function isDesignSystemId(id: string | null | undefined): id is string {
  return !!id && (id === "ds:" || id.startsWith(DS_PREFIX));
}

export function designSystemId(pathId: string) {
  return pathId.startsWith(DS_PREFIX) ? pathId : `${DS_PREFIX}${pathId}`;
}

export function designSystemPath(id: string) {
  if (id === "ds:") return "";
  return id.startsWith(DS_PREFIX) ? id.slice(DS_PREFIX.length) : id;
}

export function fallbackDesignSystemView(): DesignSystemView {
  const leaf = (id: string, label: string, kind: DesignSystemKind): DesignSystemContainer => ({
    id: designSystemId(id),
    path: id,
    label,
    kind,
    files: [],
    tokens: [],
    icons: [],
    children: [],
    empty: true,
  });
  return {
    setup: "missing",
    tokens: [],
    fileStamp: "",
    roots: [
      {
        id: "ds:foundations",
        path: "foundations",
        label: "Foundations",
        kind: "foundations",
        files: [],
        tokens: [],
        icons: [],
        empty: false,
        children: FOUNDATION_DEFAULTS.map((item) =>
          item.id === "foundations/iconography"
            ? {
                ...leaf(item.id, item.label, "group"),
                empty: false,
                children: ICONOGRAPHY_CHILDREN.map((child) => leaf(child.id, child.label, child.kind)),
              }
            : leaf(item.id, item.label, "token-set"),
        ),
      },
      {
        id: "ds:library",
        path: "library",
        label: "Component library",
        kind: "library",
        files: [],
        tokens: [],
        icons: [],
        children: [],
        empty: true,
      },
    ],
  };
}

export function findContainer(view: DesignSystemView, id: string | null): DesignSystemContainer | null {
  if (!id || id === "ds:") return null;
  const pathId = designSystemPath(id);
  const walk = (nodes: DesignSystemContainer[]): DesignSystemContainer | null => {
    for (const node of nodes) {
      if (node.path === pathId || node.id === id) return node;
      const child = walk(node.children);
      if (child) return child;
    }
    return null;
  };
  return walk(view.roots);
}

export function containerTrail(view: DesignSystemView, id: string | null): DesignSystemContainer[] {
  if (!id || id === "ds:") return [];
  const trail: DesignSystemContainer[] = [];
  const walk = (nodes: DesignSystemContainer[], stack: DesignSystemContainer[]): boolean => {
    for (const node of nodes) {
      const next = [...stack, node];
      if (node.id === id || node.path === designSystemPath(id)) {
        trail.push(...next);
        return true;
      }
      if (walk(node.children, next)) return true;
    }
    return false;
  };
  walk(view.roots, []);
  return trail;
}

export function flattenContainers(view: DesignSystemView): DesignSystemContainer[] {
  const out: DesignSystemContainer[] = [];
  const walk = (nodes: DesignSystemContainer[]) => {
    for (const node of nodes) {
      out.push(node);
      walk(node.children);
    }
  };
  walk(view.roots);
  return out;
}

export function containerFiles(container: DesignSystemContainer): string[] {
  return [...new Set([
    ...container.files,
    ...(container.source ? [container.source] : []),
    ...(container.specimen ? [container.specimen] : []),
    ...container.tokens.map((token) => token.file).filter(Boolean),
    ...container.icons.map((icon) => icon.file),
  ])];
}

export function historyContainerIds(view: DesignSystemView, id: string): string[] {
  const container = findContainer(view, id);
  if (!container) return [];
  const ids: string[] = [];
  const walk = (node: DesignSystemContainer) => {
    ids.push(node.id);
    node.children.forEach(walk);
  };
  walk(container);
  return ids;
}

export function containersForFile(view: DesignSystemView, file: string): string[] {
  const name = file.replaceAll("\\", "/");
  return flattenContainers(view).filter((container) => containerFiles(container).some((item) => {
    const owned = item.replaceAll("\\", "/");
    return owned === name || name.endsWith(`/${owned}`) || owned.endsWith(`/${name}`);
  })).map((container) => container.id);
}

export function designSystemScopeName(view: DesignSystemView, id: string | null) {
  if (!id || id === "ds:") return "Design system";
  const trail = containerTrail(view, id);
  return ["Design system", ...trail.map((item) => item.label)].join(" › ");
}

export function libraryExploreAllowed(view: DesignSystemView, id: string | null) {
  const container = findContainer(view, id);
  return container?.kind === "component";
}
