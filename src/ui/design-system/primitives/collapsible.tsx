import { Collapsible as Base, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

export function Collapsible({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Base open={open} onOpenChange={setOpen} className={clsx("flex min-h-0 flex-col border-b border-border", open ? "flex-1" : "shrink-0")}>
      <CollapsibleTrigger className="group flex h-control w-full shrink-0 items-center gap-1.5 border-0 bg-transparent px-3 text-left text-caption font-medium text-text hover:bg-surface-hover">
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-text-muted transition-transform duration-[var(--motion-fast)] group-data-[closed]:-rotate-90" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span className="text-text-muted">{count}</span>
      </CollapsibleTrigger>
      <CollapsiblePanel className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex max-h-64 min-h-0 flex-1 flex-col gap-2 overflow-auto px-3 py-2">
          {children}
        </div>
      </CollapsiblePanel>
    </Base>
  );
}
