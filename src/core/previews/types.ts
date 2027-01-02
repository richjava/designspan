import type { PreviewContext } from "./context";
import type { ViewportSize } from "./viewport";

export type Fidelity = "route" | "harnessed" | "partial" | "unavailable";

export interface PreviewState {
  nodeId: string;
  context?: PreviewContext;
  viewport?: ViewportSize;
  status: "pending" | "ready" | "failed";
  fidelity?: Fidelity;
  image?: string;
  reason?: string;
  revision: string;
  stale?: boolean;
}

export interface LivePreview {
  url?: string;
  revision: string;
  reason?: string;
}
