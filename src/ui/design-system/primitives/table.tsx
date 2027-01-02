import clsx from "clsx";
import type { ReactNode } from "react";

export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overflow-auto rounded-card border border-border">
      <table aria-label={label} className="w-full border-collapse text-body">
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ children }: { children: ReactNode }) {
  return <thead className="bg-surface-hover text-caption text-text-muted">{children}</thead>;
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function TableRow({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={clsx("border-t border-border", className)}>{children}</tr>;
}

export function TableHead({ children }: { children: ReactNode }) {
  return <th className="px-2 py-1.5 text-left font-medium">{children}</th>;
}

export function TableCell({ children, className, colSpan }: { children: ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={clsx("px-2 py-1.5 align-middle text-text", className)}>{children}</td>;
}
