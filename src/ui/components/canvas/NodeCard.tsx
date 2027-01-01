import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import clsx from "clsx";
import { AppWindow, Box, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, File, LayoutTemplate } from "lucide-react";
import type { ArchitectureNode } from "../../../core/architecture/types";
import type { PreviewState } from "../../../core/previews/types";
import { Badge, Button } from "../../design-system";
import { BuildingEffect } from "../BuildingEffect";
import { PreviewImage } from "../PreviewImage";
import { CARD_HEIGHT, CARD_WIDTH, ROOT_HEIGHT, variationCount } from "./layout";

export type CardData = {
  node: ArchitectureNode;
  path: string;
  preview?: PreviewState;
  expanded: boolean;
  variations: number;
  hiddenVariations: number;
  variationsOpen: boolean;
  building: boolean;
  related: boolean;
  onToggle: (id: string) => void;
  onToggleVariations: (id: string) => void;
  onOpen: (id: string) => void;
  onRetry: (id: string) => Promise<void>;
  onFix?: (id: string) => Promise<void>;
};
export type CardNode = Node<CardData, "card">;

const icons = { application: AppWindow, page: File, layout: LayoutTemplate, component: Box, element: Box };

export function NodeCard({ data, selected }: NodeProps<CardNode>) {
  const { node, path, preview, expanded, variations, hiddenVariations, variationsOpen, building, related, onToggle, onToggleVariations, onOpen, onRetry, onFix } = data;
  const Icon = icons[node.type];
  const isRoot = node.type === "application";
  return (
    <div className="group/card relative flex flex-col gap-1" style={{ width: CARD_WIDTH, height: isRoot ? ROOT_HEIGHT : CARD_HEIGHT }}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
      <Handle id="branch" type="source" position={Position.Bottom} isConnectable={false} style={{ left: 16 }} />
      <div className="flex h-5 items-center gap-1.5">
        <Icon aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
        <span className={clsx("truncate font-medium", selected && "text-accent")}>{node.name}</span>
        <span className="ml-auto flex gap-1">
          {building && <Badge tone="accent">Building</Badge>}
          {variations > 0 && (
            <Button
              variant="variation"
              size="badge"
              className="nodrag"
              aria-expanded={variationsOpen}
              aria-label={`${variationsOpen ? "Hide" : "Show"} ${variationCount(variations)} of ${path}`}
              onClick={(e) => { e.stopPropagation(); onToggleVariations(node.id); }}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              {variationCount(variations)}
              {variationsOpen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            </Button>
          )}
          {hiddenVariations > 0 && variations === 0 && <span title={`${variationCount(hiddenVariations)} inside ${node.name}`}><Badge tone="variation">{variationCount(hiddenVariations)} inside</Badge></span>}
          {node.uncertain && <span title={node.uncertain}><Badge tone="warning">Uncertain</Badge></span>}
          {preview?.fidelity === "partial" && <span title={preview.reason}><Badge tone="warning">Partial</Badge></span>}
        </span>
      </div>
      {isRoot ? (
        <BuildingEffect building={building} selected={selected}>
          <div className="flex size-full items-center px-3 text-caption text-text-muted">Whole application</div>
        </BuildingEffect>
      ) : (
        <div className="relative flex min-h-0 flex-1">
          <BuildingEffect building={building} selected={selected} related={related} sketch={building && !preview?.image}>
            <PreviewImage id={node.id} name={path} preview={preview} fit={node.type === "component" ? "scale" : "contain"} onRetry={onRetry} onFix={onFix} />
          </BuildingEffect>
          <Button
            variant="secondary"
            size="pill"
            className={clsx("nodrag absolute top-1.5 right-1.5 z-10", selected ? "opacity-100" : "opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100")}
            onClick={(e) => { e.stopPropagation(); onOpen(node.id); }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            Enlarge <span className="sr-only">{path}</span>
          </Button>
        </div>
      )}
      {!isRoot && node.children.length > 0 && (
        <Button
          aria-label={`${expanded ? "Collapse" : "Expand"} ${path}`}
          aria-expanded={expanded}
          size="pill"
          className="nodrag absolute top-1/2 -right-3 z-10 -translate-y-1/2"
          onClick={(e) => { e.stopPropagation(); onToggle(node.id); }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {expanded ? <ChevronLeft aria-hidden="true" /> : <>{node.children.length}<ChevronRight aria-hidden="true" /></>}
        </Button>
      )}
    </div>
  );
}
