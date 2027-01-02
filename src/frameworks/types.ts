import type { ComponentDefinition } from "../core/architecture/types";

export interface RouteEntry {
  kind: "page" | "layout";
  route: string;
  file: string;
}

export type Detection = { supported: true; version: string } | { supported: false; reason: string };

export interface DevServer {
  url: string;
  stop(): void;
}

export interface PreviewTarget {
  key: string;
  definition: ComponentDefinition;
  harness?: string;
}

export interface FrameworkAdapter {
  id: string;
  detect(projectDir: string): Detection;
  routes(projectDir: string): RouteEntry[];
  startDev(workspace: string): Promise<DevServer>;
  prepareDev?(workspace: string): void;
  mountPreviews(workspace: string, targets: PreviewTarget[], revision: string): void;
  previewPath(key: string): string;
  captureStyles: string;
  generatedFiles: string[];
}
