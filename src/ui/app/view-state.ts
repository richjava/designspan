export type CanvasView = "app" | "site" | "design-system";

export interface ViewState {
  expanded?: string[];
  collapsedVariations?: string[];
  viewport?: { x: number; y: number; zoom: number };
  canvasView?: CanvasView;
}

export function savedCanvasView(value: unknown): CanvasView {
  return value === "design-system" || value === "site" ? value : "app";
}

const key = (project: string) => `cockpit-view:${project}`;

export function readView(project: string): ViewState {
  try {
    return JSON.parse(localStorage.getItem(key(project)) ?? "{}");
  } catch {
    return {};
  }
}

export function writeView(project: string, patch: ViewState) {
  try {
    localStorage.setItem(key(project), JSON.stringify({ ...readView(project), ...patch }));
  } catch {}
}
