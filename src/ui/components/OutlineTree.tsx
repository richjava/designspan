import { Box, File, LayoutTemplate } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { otherUsages } from "../../core/architecture/shared";
import type { ArchitectureModel, NodeType } from "../../core/architecture/types";
import { Badge, TreeView, type TreeNode } from "../design-system";
import { ancestors, variationCount } from "./canvas/layout";

const icons: Partial<Record<NodeType, typeof Box>> = { page: File, layout: LayoutTemplate, component: Box };

interface Props {
  model: ArchitectureModel;
  selected: string | null;
  counts: { own: Record<string, number>; inside: Record<string, number> };
  working?: Set<string>;
  unavailable?: Set<string>;
  onSelect: (id: string | null) => void;
}

export function OutlineTree({ model, selected, counts, working, unavailable, onSelect }: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const nodes = useMemo(() => {
    const build = (id: string): TreeNode => {
      const node = model.nodes[id]!;
      const Icon = icons[node.type] ?? Box;
      const n = (counts.own[id] ?? 0) + (expanded.includes(id) ? 0 : (counts.inside[id] ?? 0));
      const busy = working?.has(id);
      const missing = unavailable?.has(id);
      const badge = busy || missing || node.uncertain || n ? (
        <span className="flex items-center gap-1">
          {busy && <Badge tone="accent"><span title={`${node.name} is being updated`}>Working</span></Badge>}
          {node.uncertain && !busy && <Badge tone="warning"><span title={node.uncertain}>Uncertain</span></Badge>}
          {missing && !busy && !node.uncertain && <Badge tone="warning"><span title={`${node.name} preview is unavailable`}>Unavailable</span></Badge>}
          {n ? <Badge tone="variation"><span title={variationCount(n)}>{n}</span></Badge> : null}
        </span>
      ) : undefined;
      const status = [busy && "Working", node.uncertain && !busy && "Uncertain", missing && !busy && !node.uncertain && "Unavailable", n ? variationCount(n) : ""].filter(Boolean);
      return { id, label: node.name, name: status.length ? `${node.name}, ${status.join(", ")}` : node.name, icon: <Icon aria-hidden="true" className="size-3.5 shrink-0" />, badge, children: node.children.map(build) };
    };
    return model.nodes[model.rootId]!.children.map(build);
  }, [model, counts, expanded, working, unavailable]);

  useEffect(() => {
    if (!selected) return;
    const parents = [selected, ...otherUsages(model, selected).map((node) => node.id)].flatMap((id) => ancestors(model, id).filter((ancestor) => ancestor !== model.rootId));
    setExpanded((prev) => (parents.every((p) => prev.includes(p)) ? prev : [...new Set([...prev, ...parents])]));
  }, [model, selected]);

  return <TreeView label="Architecture" nodes={nodes} value={selected} onChange={onSelect} expanded={expanded} onExpandedChange={setExpanded} />;
}
