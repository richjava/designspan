import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export function PopupChevron() {
  return <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-text-muted transition-transform duration-[var(--motion-fast)] group-data-[open]:rotate-180" />;
}

const tones = {
  neutral: "bg-surface-hover text-text-muted",
  accent: "bg-accent-subtle text-text",
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-danger/12 text-danger",
  variation: "bg-variation/12 text-variation",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={clsx("inline-flex h-5 items-center rounded-control px-1.5 text-caption font-medium", tones[tone])}>{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-control border border-border bg-surface-hover px-1 font-sans text-caption text-text-muted">{children}</kbd>;
}

export function PanelHeader({ children, actions, leading }: { children: ReactNode; actions?: ReactNode; leading?: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-3">
      {leading}
      <h2 className="min-w-0 flex-1 truncate text-title font-semibold">{children}</h2>
      {actions ? <div className="flex items-center gap-0.5">{actions}</div> : null}
    </div>
  );
}
