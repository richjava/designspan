import { availableContexts, previewKey, type PreviewContext } from "../../core/previews/context";
import type { ArchitectureModel } from "../../core/architecture/types";
import type { PreviewState } from "../../core/previews/types";
import { DEFAULT_VIEWPORT, VIEWPORTS, viewportById, viewportId, type ViewportId, type ViewportSize } from "../../core/previews/viewport";
import type { Previews } from "../app/previews";
import { SegmentedControl } from "../design-system";
import { CanvasOverlay } from "./CanvasOverlay";
import { PreviewImage } from "./PreviewImage";
import { PreviewViewport, ViewportSizeLabel } from "./PreviewViewport";

export interface CompareItem {
  id: string;
  nodeId: string;
  title: string;
}

interface Props {
  items: CompareItem[] | null;
  model: ArchitectureModel;
  context: PreviewContext;
  viewport: ViewportSize;
  previews: Previews;
  onContext: (context: PreviewContext) => void;
  onViewport: (viewport: ViewportSize) => void;
  onClose: () => void;
  onRetry: (id: string, context: PreviewContext, viewport: ViewportSize) => Promise<void>;
  onFix?: (id: string) => Promise<void>;
}

const labels: Record<PreviewContext, string> = { isolated: "Isolated", parent: "Parent", page: "Page" };

function sharedContexts(model: ArchitectureModel, items: CompareItem[]) {
  return (["isolated", "parent", "page"] as PreviewContext[]).filter((context) => items.every((item) => availableContexts(model, item.nodeId).includes(context)));
}

export function CompareOverlay({ items, model, context, viewport, previews, onContext, onViewport, onClose, onRetry, onFix }: Props) {
  const open = !!items && items.length >= 2;
  const contexts = items ? sharedContexts(model, items) : [];
  const active = contexts.includes(context) ? context : "isolated";
  if (!open || !items) return null;
  return (
    <CanvasOverlay title="Compare" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-3">
            {contexts.length > 1 && (
              <SegmentedControl
                label="Preview context"
                value={active}
                onChange={onContext}
                options={contexts.map((value) => ({ value, label: labels[value] }))}
              />
            )}
            <SegmentedControl
              label="Preview viewport"
              value={viewportId(viewport)}
              onChange={(next: ViewportId) => onViewport(viewportById(next) ?? DEFAULT_VIEWPORT)}
              options={VIEWPORTS.map((item) => ({ value: item.id, label: item.label }))}
            />
            <ViewportSizeLabel viewport={viewport} />
          </div>
          <div className="grid min-h-0 flex-1 gap-3 overflow-auto" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map((item) => {
              const preview: PreviewState | undefined = previews[previewKey(item.id, active, viewport)];
              return (
                <figure key={item.id} className="flex min-h-0 min-w-0 flex-col gap-2">
                  <figcaption className="truncate text-label font-medium">{item.title}</figcaption>
                  <div className="min-h-0 flex-1 overflow-hidden rounded-card bg-canvas p-3">
                    <PreviewViewport viewport={preview?.viewport ?? viewport}>
                      <PreviewImage
                        id={item.id}
                        name={item.title}
                        preview={preview}
                        fit="scale"
                        onRetry={(id) => onRetry(id, active, viewport)}
                        onFix={onFix}
                      />
                    </PreviewViewport>
                  </div>
                </figure>
              );
            })}
          </div>
    </CanvasOverlay>
  );
}
