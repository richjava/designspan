import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";

function lineOverflows(el: HTMLElement) {
  const clamped = el.classList.contains("line-clamp-1");
  if (!clamped) el.classList.add("line-clamp-1");
  const overflows = el.scrollHeight > el.clientHeight + 1;
  if (!clamped) el.classList.remove("line-clamp-1");
  return overflows;
}

export function OverflowLine({
  children,
  moreLabel,
  lessLabel,
}: {
  children: ReactNode;
  moreLabel: string;
  lessLabel: string;
}) {
  const content = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const clamp = overflows && !open;

  useLayoutEffect(() => {
    const el = content.current;
    if (!el) return;
    const measure = () => {
      const next = lineOverflows(el);
      setOverflows(next);
      if (!next) setOpen(false);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.parentElement) observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, [open]);

  return (
    <div className="flex min-w-0 items-start gap-1">
      <div ref={content} className={clsx("min-w-0 flex-1", clamp && "line-clamp-1", open && "max-h-64 overflow-auto")}>
        {children}
      </div>
      {overflows && (
        <Button
          variant="ghost"
          size="badge"
          className="shrink-0 px-0.5"
          aria-expanded={open}
          aria-label={open ? lessLabel : moreLabel}
          tooltip={open ? lessLabel : moreLabel}
          onClick={() => setOpen((current) => !current)}
        >
          <ChevronDown aria-hidden="true" className={clsx("transition-transform duration-[var(--motion-fast)]", !open && "-rotate-90")} />
        </Button>
      )}
    </div>
  );
}
