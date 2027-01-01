import { useEffect, useState } from "react";
import { availableContexts, type PreviewContext } from "../../core/previews/context";
import type { ArchitectureModel } from "../../core/architecture/types";
import type { LivePreview, PreviewState } from "../../core/previews/types";
import { DEFAULT_VIEWPORT, VIEWPORTS, viewportById, viewportId, type ViewportId, type ViewportSize } from "../../core/previews/viewport";
import { api } from "../app/api";
import { Badge, Button, SegmentedControl } from "../design-system";
import { CanvasOverlay } from "./CanvasOverlay";
import { PreviewImage } from "./PreviewImage";
import { PreviewViewport, ViewportSizeLabel } from "./PreviewViewport";

interface Props {
  id: string | null;
  nodeId: string | null;
  title: string;
  model: ArchitectureModel;
  context: PreviewContext;
  viewport: ViewportSize;
  preview?: PreviewState;
  hint?: string;
  captureOnly?: boolean;
  onContext: (context: PreviewContext) => void;
  onViewport: (viewport: ViewportSize) => void;
  onClose: () => void;
  onRetry: (id: string) => Promise<void>;
  onFix?: (id: string) => Promise<void>;
}

const labels: Record<PreviewContext, string> = { isolated: "Isolated", parent: "Parent", page: "Page" };

export function PreviewOverlay({ id, nodeId, title, model, context, viewport, preview, hint, captureOnly, onContext, onViewport, onClose, onRetry, onFix }: Props) {
  const contexts = nodeId ? availableContexts(model, nodeId) : [];
  const [mode, setMode] = useState<"capture" | "live">("capture");
  const [live, setLive] = useState<LivePreview | null>(null);
  const [liveError, setLiveError] = useState<string>();
  const [liveAttempt, setLiveAttempt] = useState(0);
  const size = preview?.viewport ?? viewport;

  useEffect(() => {
    setMode("capture");
    setLive(null);
    setLiveError(undefined);
  }, [id]);

  useEffect(() => {
    if (!id || mode !== "live" || captureOnly) {
      void api.stopLivePreview().catch(() => {});
      return;
    }
    let cancelled = false;
    setLive(null);
    setLiveError(undefined);
    api.livePreview(id, context).then(
      (next) => {
        if (!cancelled) setLive(next);
      },
      (error: Error) => {
        if (!cancelled) setLiveError(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, context, mode, preview?.revision, liveAttempt, captureOnly]);

  const close = () => {
    setMode("capture");
    onClose();
  };

  if (!id) return null;

  return (
    <CanvasOverlay title={title} onClose={close}>
      <div className="flex flex-wrap items-center gap-3">
            {!captureOnly && contexts.length > 1 && (
              <SegmentedControl
                label="Preview context"
                value={contexts.includes(context) ? context : "isolated"}
                onChange={onContext}
                options={contexts.map((value) => ({ value, label: labels[value] }))}
              />
            )}
            {!captureOnly && (
              <SegmentedControl
                label="Preview mode"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "capture", label: "Capture" },
                  { value: "live", label: "Live" },
                ]}
              />
            )}
            {!captureOnly && (
              <SegmentedControl
                label="Preview viewport"
                value={viewportId(viewport)}
                onChange={(next: ViewportId) => onViewport(viewportById(next) ?? DEFAULT_VIEWPORT)}
                options={VIEWPORTS.map((item) => ({ value: item.id, label: item.label }))}
              />
            )}
            <ViewportSizeLabel viewport={captureOnly ? size : viewport} />
            {hint && <p className="text-caption text-text-muted">{hint}</p>}
          </div>
          {preview?.status === "ready" && preview.reason && mode === "capture" && (
            <div className="flex items-center gap-2 text-text-muted">
              <Badge tone="warning">Partial</Badge>
              {preview.reason}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-hidden rounded-card bg-canvas p-4">
            <PreviewViewport viewport={mode === "live" ? viewport : size}>
              {mode === "live" ? (
                live?.url ? (
                  <iframe title={`Live preview of ${title}`} src={live.url} className="size-full rounded-card border-0 bg-surface" referrerPolicy="no-referrer" />
                ) : live?.reason || liveError ? (
                  <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-text-muted">
                    <p className="text-caption">{live?.reason ?? liveError}</p>
                    <div className="flex flex-wrap justify-center gap-1">
                      <Button variant="ghost" onClick={() => setLiveAttempt((n) => n + 1)}>Retry</Button>
                      {onFix && /harness|sample parameters|needs a preview/i.test(live?.reason ?? liveError ?? "") && (
                        <Button variant="ghost" onClick={() => onFix(id)}>Fix preview</Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div role="status" aria-label={`Loading live preview of ${title}`} className="preview-loading size-full" />
                )
              ) : (
                <PreviewImage id={id} name={title} preview={preview} fit="scale" onRetry={onRetry} onFix={onFix} />
              )}
            </PreviewViewport>
          </div>
    </CanvasOverlay>
  );
}
