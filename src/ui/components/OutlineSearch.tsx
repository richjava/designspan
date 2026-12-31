import { useMemo } from "react";
import { usagePath } from "../../core/architecture/shared";
import type { ArchitectureModel, ArchitectureNode } from "../../core/architecture/types";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList } from "../design-system";

function nodesOf(model: ArchitectureModel): ArchitectureNode[] {
  const walk = (id: string): ArchitectureNode[] => {
    const node = model.nodes[id];
    if (!node) return [];
    if (id === model.rootId) return node.children.flatMap(walk);
    return [node, ...node.children.flatMap(walk)];
  };
  return walk(model.rootId);
}

export function OutlineSearch({ model, selected, onSelect }: { model: ArchitectureModel; selected: string | null; onSelect: (id: string) => void }) {
  const items = useMemo(
    () => nodesOf(model).map((node) => ({ id: node.id, path: usagePath(model, node.id), name: node.name, route: node.route })),
    [model],
  );
  const value = selected && items.some((item) => item.id === selected) ? selected : null;

  return (
    <Combobox
      value={value}
      onValueChange={(next: string | null) => {
        if (next) onSelect(next);
      }}
    >
      <ComboboxLabel className="sr-only">Search nodes</ComboboxLabel>
      <ComboboxInput aria-label="Search nodes" placeholder="Search nodes" autoComplete="off" />
      <ComboboxContent>
        <ComboboxEmpty>No matching nodes.</ComboboxEmpty>
        <ComboboxList>
          {items.map((item) => (
            <ComboboxItem key={item.id} value={item.id} label={item.path} keywords={[item.name, item.path, item.route].filter((part): part is string => !!part)}>
              {item.path}
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
