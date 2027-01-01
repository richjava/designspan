import "@xyflow/react/base.css";
import { Background, BackgroundVariant, Panel, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type NodeHandle } from "@xyflow/react";
import { Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { otherUsages, usagePath } from "../../../core/architecture/shared";
import type { ArchitectureModel } from "../../../core/architecture/types";
import { variationKey, type VariationView } from "../../../core/variations/types";
import type { Previews } from "../../app/previews";
import { readView, writeView } from "../../app/view-state";
import { Button, IconButton } from "../../design-system";
import { ancestors, CARD_WIDTH, cardHeight, layoutTree, neighbour, VARIATION_HEIGHT, variationCounts, type Placed } from "./layout";
import { NodeCard, type CardNode } from "./NodeCard";
import { VariationCard, variationLabel, type VariationActions, type VariationNode } from "./VariationCard";

const nodeTypes = { card: NodeCard, variation: VariationCard };
const fitOptions = { padding: "8%", maxZoom: 1 } as const;
export const MAX_ZOOM = 6;
const handles = (height: number): NodeHandle[] => [
  { type: "target", position: Position.Left, x: 0, y: height / 2 },
  { type: "source", position: Position.Right, x: CARD_WIDTH, y: height / 2 },
  { id: "branch", type: "source", position: Position.Bottom, x: 16, y: height },
];
const variationHandles: NodeHandle[] = [
  { type: "target", position: Position.Left, x: 0, y: VARIATION_HEIGHT / 2 },
  { id: "branch", type: "source", position: Position.Bottom, x: 16, y: VARIATION_HEIGHT },
];
const duration = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 280);

function cardName(model: ArchitectureModel, id: string, variation?: VariationView, preview?: { status?: string; fidelity?: string }) {
  const path = usagePath(model, variation?.nodeId ?? id) || model.nodes[id]?.name || id;
  if (!variation) {
    const node = model.nodes[id];
    return [path, node?.uncertain && "Uncertain", preview?.status === "failed" && "Preview unavailable", preview?.fidelity === "partial" && "Partial"].filter(Boolean).join(", ");
  }
  return [
    variationLabel(variation),
    path,
    variation.status === "building" && "Building",
    variation.status === "failed" && "Failed",
    variation.state && variation.state !== "default" && variation.state,
    (variation.designSystem?.length ?? 0) > 0 && "Design system",
    variation.outOfScope.length > 0 && `Also changed: ${variation.outOfScope.join(", ")}`,
    preview?.status === "failed" && "Preview unavailable",
    preview?.fidelity === "partial" && "Partial",
  ].filter(Boolean).join(", ");
}

function currentNode(model: ArchitectureModel, selected: string, variations: VariationView[]) {
  return variations.find((v) => variationKey(v.id) === selected)?.nodeId ?? (model.nodes[selected] ? selected : "");
}

interface Props {
  project: string;
  model: ArchitectureModel;
  previews: Previews;
  variations: VariationView[];
  editing: string[];
  actions: VariationActions;
  selected: string | null;
  picked: Set<string>;
  expanded: Set<string>;
  collapsedVariations: Set<string>;
  onSelect: (id: string | null, additive?: boolean, keepPicked?: boolean) => void;
  onCompare?: () => void;
  onToggle: (id: string) => void;
  onToggleVariations: (id: string) => void;
  onOpen: (id: string) => void;
  onNeedPreviews: (ids: string[]) => void;
  onRetry: (id: string) => Promise<void>;
  onFix?: (id: string) => Promise<void>;
}

function Flow({ project, model, previews, variations, editing, actions, selected, picked, expanded, collapsedVariations, onSelect, onCompare, onToggle, onToggleVariations, onOpen, onNeedPreviews, onRetry, onFix }: Props) {
  const flow = useReactFlow<CardNode | VariationNode>();
  const root = useRef<HTMLDivElement>(null);
  const [initial] = useState(() => readView(project).viewport);
  const placed = useMemo(() => layoutTree(model, expanded, variations.filter((v) => !collapsedVariations.has(v.nodeId))), [model, expanded, variations, collapsedVariations]);
  const counts = useMemo(() => variationCounts(model, variations), [model, variations]);
  const related = useMemo(() => new Set((selected ? otherUsages(model, currentNode(model, selected, variations)) : []).map((node) => node.id)), [model, selected, variations]);
  const heightOf = (p: Placed) => (p.variation ? VARIATION_HEIGHT : cardHeight(model, p.id));

  useEffect(() => {
    const ordered = [...placed].filter((p) => p.id !== model.rootId && !p.variation).sort((a, b) => a.x - b.x || a.y - b.y);
    onNeedPreviews(ordered.map((p) => p.id));
  }, [placed, model.rootId, onNeedPreviews]);

  useEffect(() => {
    const p = placed.find((n) => n.id === selected);
    const el = root.current?.getBoundingClientRect();
    if (!p || !el) return;
    const { x, y, zoom } = flow.getViewport();
    const h = heightOf(p);
    const left = p.x * zoom + x, top = p.y * zoom + y;
    const visible = left >= 0 && top >= 0 && left + CARD_WIDTH * zoom <= el.width && top + h * zoom <= el.height;
    if (!visible) flow.setCenter(p.x + CARD_WIDTH / 2, p.y + h / 2, { zoom, duration: duration() });
  }, [selected, placed, flow, model]);

  const current = placed.find((p) => p.id === selected);
  const anchor = current?.variation?.nodeId ?? selected;
  const path = new Set(anchor ? [anchor, ...ancestors(model, anchor)] : []);
  const nodes: (CardNode | VariationNode)[] = placed.map((p) => p.variation ? {
    id: p.id,
    type: "variation",
    position: { x: p.x, y: p.y },
    width: CARD_WIDTH,
    height: VARIATION_HEIGHT,
    measured: { width: CARD_WIDTH, height: VARIATION_HEIGHT },
    handles: variationHandles,
    selected: p.id === selected || picked.has(p.id),
    ariaLabel: cardName(model, p.id, p.variation, previews[p.id]),
    data: { variation: p.variation, preview: previews[p.id], fit: model.nodes[p.variation.nodeId]?.type === "component" ? "scale" : "contain", actions, onOpen, onRetry },
  } : {
    id: p.id,
    type: "card",
    position: { x: p.x, y: p.y },
    width: CARD_WIDTH,
    height: cardHeight(model, p.id),
    measured: { width: CARD_WIDTH, height: cardHeight(model, p.id) },
    handles: handles(cardHeight(model, p.id)),
    selected: p.id === selected || picked.has(p.id),
    ariaLabel: cardName(model, p.id, undefined, previews[p.id]),
    data: { node: model.nodes[p.id]!, path: usagePath(model, p.id) || model.nodes[p.id]!.name, preview: previews[p.id], expanded: expanded.has(p.id), variations: counts.own[p.id] ?? 0, hiddenVariations: expanded.has(p.id) || p.id === model.rootId ? 0 : (counts.inside[p.id] ?? 0), variationsOpen: !collapsedVariations.has(p.id), building: editing.includes(p.id), related: related.has(p.id), onToggle, onToggleVariations, onOpen, onRetry, onFix },
  });
  const building = new Set([...editing, ...variations.filter((v) => v.status === "building").map((v) => variationKey(v.id))]);
  const edges: Edge[] = placed
    .filter((p) => p.parentId)
    .map((p) => {
      const pulse = building.has(p.id) || building.has(p.variation?.nodeId ?? "");
      return p.variation
        ? { id: `${p.parentId}->${p.id}`, source: p.parentId!, sourceHandle: "branch", target: p.id, type: "smoothstep", focusable: false, className: pulse ? "variation-edge building-edge" : "variation-edge" }
        : { id: `${p.parentId}->${p.id}`, source: p.parentId!, target: p.id, type: "smoothstep", focusable: false, className: [path.has(p.id) ? "tree-edge-active" : "", pulse ? "building-edge" : ""].filter(Boolean).join(" ") || undefined };
    });

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!root.current?.contains(document.activeElement)) return;
      e.preventDefault();
      const siblings = placed.filter((p) => p.variation && p.variation.nodeId === anchor);
      const i = siblings.findIndex((p) => p.id === selected);
      let next: string | null | undefined;
      if (current?.variation) {
        next = e.key === "ArrowDown" ? (siblings[i + 1]?.id ?? neighbour(model, anchor, e.key)) : e.key === "ArrowUp" ? (siblings[i - 1]?.id ?? anchor) : e.key === "ArrowLeft" ? anchor : null;
      } else if (e.key === "ArrowDown" && siblings[0]) {
        next = siblings[0].id;
      } else {
        next = neighbour(model, selected, e.key);
        if (e.key === "ArrowUp" && next) next = placed.findLast((p) => p.variation?.nodeId === next)?.id ?? next;
      }
      if (!next) return;
      onSelect(next, false, true);
      requestAnimationFrame(() => {
        root.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(next)}"]`)?.focus({ preventScroll: true });
      });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const onFocus = (e: FocusEvent) => {
    const el = e.target as HTMLElement;
    const id = el.classList.contains("react-flow__node") ? el.dataset.id : undefined;
    if (id && id !== model.rootId && id !== selected) onSelect(id, false, true);
  };

  return (
    <div ref={root} className="min-h-0 flex-1 outline-none" tabIndex={-1} onFocus={onFocus}>
      <ReactFlow
        aria-label="Canvas"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        elevateEdgesOnSelect={false}
        disableKeyboardA11y
        fitView={!initial}
        fitViewOptions={fitOptions}
        defaultViewport={initial}
        minZoom={0.1}
        maxZoom={MAX_ZOOM}
        panOnScroll
        zoomOnDoubleClick={false}
        onMoveEnd={(_, viewport) => writeView(project, { viewport })}
        onNodeClick={(event, n) => {
          onSelect(n.id === model.rootId ? null : n.id, event.shiftKey || event.metaKey || event.ctrlKey);
          if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
        }}
        onNodeDoubleClick={(_, n) => n.id !== model.rootId && onOpen(n.id)}
        onPaneClick={() => onSelect(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--canvas-dot)" bgColor="var(--canvas)" />
        <Panel position="bottom-left" className="flex gap-0.5 rounded-card border border-border bg-surface p-0.5 shadow-float">
          <IconButton label="Zoom out" onClick={() => void flow.zoomOut()}><Minus aria-hidden="true" /></IconButton>
          <IconButton label="Zoom in" onClick={() => void flow.zoomIn()}><Plus aria-hidden="true" /></IconButton>
          <IconButton label="Fit to view" onClick={() => void flow.fitView({ ...fitOptions, duration: duration() })}><Maximize aria-hidden="true" /></IconButton>
          {picked.size >= 2 && onCompare && (
            <Button variant="secondary" onClick={onCompare}>Compare</Button>
          )}
        </Panel>
      </ReactFlow>
    </div>
  );
}

export function Canvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Flow {...props} />
    </ReactFlowProvider>
  );
}
