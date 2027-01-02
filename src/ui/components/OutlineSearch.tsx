import { useMemo } from "react";
import { usagePath } from "../../core/architecture/shared";
import type { ArchitectureModel, ArchitectureNode } from "../../core/architecture/types";
import { flattenContainers, type DesignSystemView } from "../../core/design-system-types";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList } from "../design-system";

function nodesOf(model: ArchitectureModel): ArchitectureNode[] {
  const walk = (id: string): ArchitectureNode[] => {
    const node = model.nodes[id];
    if (!node) return [];
    if (id === model.rootId) return node.children.flatMap(walk);
    if (id.startsWith("ds:")) return [];
    return [node, ...node.children.flatMap(walk)];
  };
  return walk(model.rootId).filter((node) => !node.id.startsWith("ds:"));
}

export function OutlineSearch({
  model,
  selected,
  onSelect,
  designSystem,
}: {
  model: ArchitectureModel;
  selected: string | null;
  onSelect: (id: string) => void;
  designSystem?: DesignSystemView | null;
}) {
  const items = useMemo(() => {
    if (designSystem) {
      return flattenContainers(designSystem).map((container) => ({
        id: container.id,
        path: ["Design system", ...container.path.split("/").map((part, index, parts) => flattenContainers(designSystem).find((item) => item.path === parts.slice(0, index + 1).join("/"))?.label ?? part)].join(" › "),
        name: container.unused ? `${container.label}, Unused` : container.label,
        route: undefined as string | undefined,
      }));
    }
    return nodesOf(model).map((node) => ({ id: node.id, path: usagePath(model, node.id), name: node.name, route: node.route }));
  }, [model, designSystem]);
  const value = selected && items.some((item) => item.id === selected) ? selected : null;

  return (
    <Combobox
      value={value}
      onValueChange={(next: string | null) => {
        if (next) onSelect(next);
      }}
    >
      <ComboboxLabel className="sr-only">{designSystem ? "Search containers" : "Search nodes"}</ComboboxLabel>
      <ComboboxInput aria-label={designSystem ? "Search containers" : "Search nodes"} placeholder={designSystem ? "Search containers" : "Search nodes"} autoComplete="off" />
      <ComboboxContent>
        <ComboboxEmpty>{designSystem ? "No matching containers." : "No matching nodes."}</ComboboxEmpty>
        <ComboboxList>
          {items.map((item) => (
            <ComboboxItem key={item.id} value={item.id} label={item.path} keywords={[item.name, item.path, item.route, item.name.endsWith(", Unused") ? "Unused" : undefined].filter((part): part is string => !!part)}>
              {item.path}
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
