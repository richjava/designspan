import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "../design-system";

export function CanvasOverlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, [title]);

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={title}
      data-canvas-overlay=""
      className="absolute inset-0 z-20 flex min-h-0 flex-col gap-3 bg-surface p-4 outline-none"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="truncate text-title font-semibold">{title}</h2>
        <IconButton label="Close" onClick={onClose}>
          <X aria-hidden="true" />
        </IconButton>
      </div>
      {children}
    </section>
  );
}
