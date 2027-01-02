import { Box, Layers, Palette } from "lucide-react";
import { useMemo } from "react";
import type { DesignSystemContainer, DesignSystemView } from "../../core/design-system-types";
import { Badge, TreeView, type TreeNode } from "../design-system";

export function DesignSystemTree({ view, selected, working, onSelect }: { view: DesignSystemView; selected: string | null; working?: Set<string>; onSelect: (id: string | null) => void }) {
  const nodes = useMemo(() => view.roots.map((root) => toTree(root, working)), [view, working]);
  return <TreeView label="Navigator" nodes={nodes} value={selected && selected !== "ds:" ? selected : null} onChange={onSelect} defaultExpanded={view.roots.map((root) => root.id)} />;
}

function toTree(container: DesignSystemContainer, working?: Set<string>): TreeNode {
  const Icon = container.kind === "library" || container.kind === "component" ? Box : container.kind === "foundations" ? Palette : Layers;
  const busy = working?.has(container.id) || (working?.has("ds:") && (container.kind === "foundations" || container.kind === "library"));
  const status = [busy && "Working", container.empty && "Empty", container.unused && "Unused"].filter(Boolean);
  const badge = busy || container.unused ? (
    <span className="flex items-center gap-1">
      {busy ? <Badge tone="accent"><span title={`${container.label} is being updated`}>Working</span></Badge> : null}
      {container.unused && !busy ? <Badge>Unused</Badge> : null}
    </span>
  ) : undefined;
  return {
    id: container.id,
    label: container.label,
    name: status.length ? `${container.label}, ${status.join(", ")}` : container.label,
    icon: <Icon aria-hidden="true" className="size-3.5 shrink-0" />,
    badge,
    children: container.children.map((child) => toTree(child, working)),
  };
}
