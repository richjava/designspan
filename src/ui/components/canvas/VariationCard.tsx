import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import clsx from "clsx";
import { Archive, Check, Copy, Maximize2, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import type { PreviewState } from "../../../core/previews/types";
import type { VariationView } from "../../../core/variations/types";
import { nodeStateLabel } from "../../../core/variations/states";
import { Badge, Button, IconButton } from "../../design-system";
import { BuildingEffect } from "../BuildingEffect";
import { PreviewImage } from "../PreviewImage";
import { CARD_WIDTH, VARIATION_HEIGHT } from "./layout";

export interface VariationActions {
  choose: (id: string) => Promise<void>;
  duplicate: (id: string) => Promise<void>;
  archive: (id: string) => Promise<void>;
  discard: (id: string) => Promise<void>;
  retry: (id: string) => Promise<void>;
}

export type VariationData = {
  variation: VariationView;
  preview?: PreviewState;
  fit: "contain" | "scale";
  actions: VariationActions;
  onOpen: (id: string) => void;
  onRetry: (id: string) => Promise<void>;
};
export type VariationNode = Node<VariationData, "variation">;

export const variationLabel = (v: VariationView) => `${v.letter}: ${v.name}`;

export function VariationCard({ id, data, selected }: NodeProps<VariationNode>) {
  const { variation: v, preview, fit, actions, onOpen, onRetry } = data;
  const label = variationLabel(v);
  const ready = v.status === "candidate";
  const stop = (run: (id: string) => Promise<void>) => (e: { stopPropagation(): void }) => {
    e.stopPropagation();
    return run(v.id);
  };
  return (
    <div className="group/card relative flex flex-col gap-1" style={{ width: CARD_WIDTH, height: VARIATION_HEIGHT }}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Handle id="branch" type="source" position={Position.Bottom} isConnectable={false} style={{ left: 16 }} />
      <div className="flex h-5 items-center gap-1.5">
        <span className={clsx("truncate font-medium", selected ? "text-accent" : "text-variation")} title={v.brief}>{label}</span>
        <span className="ml-auto flex gap-1">
          {v.state && v.state !== "default" && <Badge>{nodeStateLabel(v.state)}</Badge>}
          {(v.designSystem?.length ?? 0) > 0 && (
            <span title={`Changes the design system: ${v.designSystem.join(", ")}`}>
              <Badge tone="warning">Design system</Badge>
            </span>
          )}
          {v.outOfScope.length > 0 && (
            <span title={`Also changed: ${v.outOfScope.join(", ")}`}>
              <Badge tone="warning">+{v.outOfScope.length} {v.outOfScope.length === 1 ? "file" : "files"}</Badge>
            </span>
          )}
          {v.status === "building" && <Badge tone="accent">Building</Badge>}
          {v.status === "failed" && <Badge tone="danger">Failed</Badge>}
          {preview?.fidelity === "partial" && <span title={preview.reason}><Badge tone="warning">Partial</Badge></span>}
        </span>
      </div>
      <BuildingEffect building={v.status === "building"} sketch={v.status === "building" && !preview?.image} selected={selected} variation>
        {v.status === "failed" ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-text-muted">
            <TriangleAlert aria-hidden="true" className="size-4 text-danger" />
            <p className="line-clamp-3 text-caption">{v.reason || "This variation failed."}</p>
            <div className="flex gap-1">
              <Button variant="ghost" className="nodrag" onClick={stop(actions.retry)}><RotateCcw aria-hidden="true" /> Retry <span className="sr-only">{label}</span></Button>
              <Button variant="ghost" className="nodrag" onClick={stop(actions.discard)}>Discard <span className="sr-only">{label}</span></Button>
            </div>
          </div>
        ) : (
          <PreviewImage id={id} name={label} preview={preview} fit={fit} onRetry={onRetry} />
        )}
      </BuildingEffect>
      <div
        className={clsx("nodrag flex h-control items-center gap-1 transition-opacity", selected || v.status === "failed" ? "opacity-100" : "opacity-0 group-hover/card:opacity-100 focus-within:opacity-100")}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <Button variant="primary" disabled={!ready} onClick={stop(actions.choose)}>
          <Check aria-hidden="true" /> Choose <span className="sr-only">{label}</span>
        </Button>
        <IconButton label={`Enlarge ${label}`} disabled={v.status === "failed"} onClick={(e) => { e.stopPropagation(); onOpen(id); }}><Maximize2 aria-hidden="true" /></IconButton>
        <IconButton label={`Duplicate ${label}`} disabled={!ready} onClick={stop(actions.duplicate)}><Copy aria-hidden="true" /></IconButton>
        <IconButton label={`Archive ${label}`} disabled={!ready} onClick={stop(actions.archive)}><Archive aria-hidden="true" /></IconButton>
        <IconButton label={`Discard ${label}`} disabled={v.status === "building"} onClick={stop(actions.discard)}><Trash2 aria-hidden="true" /></IconButton>
      </div>
    </div>
  );
}
