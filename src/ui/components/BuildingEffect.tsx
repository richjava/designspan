import clsx from "clsx";
import type { ReactNode } from "react";

interface Props {
  building?: boolean;
  sketch?: boolean;
  selected?: boolean;
  related?: boolean;
  variation?: boolean;
  children: ReactNode;
}

export function BuildingEffect({ building, sketch, selected, related, variation, children }: Props) {
  return (
    <div
      className={clsx(
        "relative min-h-0 flex-1 overflow-hidden rounded-card border bg-surface",
        selected ? "border-accent ring-2 ring-accent" : related ? "border-accent" : variation ? "border-variation" : "border-border",
        building && "building-card",
        sketch && "building-sketch",
      )}
      aria-busy={building || undefined}
    >
      {children}
      {building && <div aria-hidden="true" className="building-shimmer pointer-events-none absolute inset-0" />}
    </div>
  );
}
