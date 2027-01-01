import { createResizableController, Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/react/resizable";
import { Tree, TreeGroup, TreeItem, TreeItemIndicator, TreeItemLabel } from "@ui-sdk/react/tree";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

export { createResizableController } from "@ui-sdk/react/resizable";

export function Panels({ id, label, controller, onLayoutChange, onLayoutCommit, children }: { id: string; label: string; controller?: ReturnType<typeof createResizableController>; onLayoutChange?: () => void; onLayoutCommit?: () => void; children: ReactNode }) {
  return (
    <Resizable autoSaveId={id} aria-label={label} controller={controller} onLayoutChange={onLayoutChange} onLayoutCommit={onLayoutCommit} className="h-full min-h-0 rounded-none border-0">
      {children}
    </Resizable>
  );
}

export function Panel({ className, ...props }: Omit<ComponentProps<typeof ResizablePanel>, "className"> & { className?: string }) {
  return <ResizablePanel className={clsx("group flex flex-col p-0", className)} {...props} />;
}

export function PanelHandle({ label }: { label: string }) {
  return <ResizableHandle aria-label={label} />;
}

export function SidebarBody({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return collapsed ? null : <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}

export function SidebarRail({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return collapsed ? <div className="flex h-full flex-col items-center py-1">{children}</div> : null;
}

export interface TreeNode {
  id: string;
  label: string;
  name?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  children?: TreeNode[];
}

function Items({ nodes }: { nodes: TreeNode[] }) {
  return nodes.map((node) => (
    <TreeItem key={node.id} value={node.id} label={node.label} aria-label={node.name ?? node.label} className="flex flex-wrap items-center">
      <TreeItemLabel className="flex h-control w-full min-w-0 items-center gap-1.5 data-selected:bg-accent-subtle data-selected:font-semibold data-selected:text-text">
        {node.children?.length ? (
          <TreeItemIndicator>
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </TreeItemIndicator>
        ) : null}
        {node.icon}
        <span className="truncate">{node.label}</span>
        {node.name && node.name !== node.label ? <span className="sr-only">{node.name.slice(node.label.length)}</span> : null}
        {node.badge && <span className="ml-auto shrink-0" aria-hidden="true">{node.badge}</span>}
      </TreeItemLabel>
      {node.children?.length ? (
        <TreeGroup className="w-full">
          <Items nodes={node.children} />
        </TreeGroup>
      ) : null}
    </TreeItem>
  ));
}

export function TreeView({
  label,
  nodes,
  value,
  onChange,
  defaultExpanded,
  expanded,
  onExpandedChange,
}: {
  label: string;
  nodes: TreeNode[];
  value: string | null;
  onChange: (id: string | null) => void;
  defaultExpanded?: string[];
  expanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
}) {
  return (
    <Tree aria-label={label} value={value} onValueChange={(id) => onChange(typeof id === "string" ? id : null)} defaultExpanded={defaultExpanded} expanded={expanded} onExpandedChange={onExpandedChange} expandOnPress={false} className="max-w-none">
      <Items nodes={nodes} />
    </Tree>
  );
}
