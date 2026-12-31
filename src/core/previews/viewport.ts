export interface ViewportSize {
  width: number;
  height: number;
}

export const VIEWPORTS = [
  { id: "desktop", label: "Desktop", width: 1280, height: 800 },
  { id: "tablet", label: "Tablet", width: 768, height: 1024 },
  { id: "mobile", label: "Mobile", width: 390, height: 844 },
] as const;

export type ViewportId = (typeof VIEWPORTS)[number]["id"];

export const DEFAULT_VIEWPORT: ViewportSize = { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height };
export const DEFAULT_VIEWPORT_ID: ViewportId = VIEWPORTS[0].id;

export function sameViewport(a: ViewportSize, b: ViewportSize) {
  return a.width === b.width && a.height === b.height;
}

export function isDefaultViewport(viewport: ViewportSize) {
  return sameViewport(viewport, DEFAULT_VIEWPORT);
}

export function viewportKey(viewport: ViewportSize = DEFAULT_VIEWPORT) {
  return `${viewport.width}x${viewport.height}`;
}

export function viewportLabel(viewport: ViewportSize = DEFAULT_VIEWPORT) {
  return `${viewport.width} × ${viewport.height}`;
}

export function viewportById(id: string) {
  return VIEWPORTS.find((viewport) => viewport.id === id);
}

export function viewportId(viewport: ViewportSize = DEFAULT_VIEWPORT): ViewportId {
  return VIEWPORTS.find((item) => sameViewport(item, viewport))?.id ?? DEFAULT_VIEWPORT_ID;
}

export function parseViewport(value: unknown): ViewportSize {
  if (typeof value === "string") {
    const named = viewportById(value);
    if (named) return { width: named.width, height: named.height };
    const match = /^(\d+)x(\d+)$/.exec(value);
    if (match) {
      const namedSize = VIEWPORTS.find((item) => item.width === Number(match[1]) && item.height === Number(match[2]));
      if (namedSize) return { width: namedSize.width, height: namedSize.height };
    }
  }
  if (value && typeof value === "object" && "width" in value && "height" in value) {
    const width = Number((value as ViewportSize).width);
    const height = Number((value as ViewportSize).height);
    const named = VIEWPORTS.find((item) => item.width === width && item.height === height);
    if (named) return { width: named.width, height: named.height };
  }
  return DEFAULT_VIEWPORT;
}

export function isViewportId(value: unknown): value is ViewportId {
  return typeof value === "string" && VIEWPORTS.some((viewport) => viewport.id === value);
}
