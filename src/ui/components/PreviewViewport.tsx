import { useEffect, useRef, useState, type ReactNode } from "react";
import { viewportLabel, type ViewportSize } from "../../core/previews/viewport";

export function PreviewViewport({ viewport, children }: { viewport: ViewportSize; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const update = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) {
        setScale(1);
        return;
      }
      setScale(Math.min(1, width / viewport.width, height / viewport.height));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewport.height, viewport.width]);

  return (
    <div ref={frame} className="flex size-full min-h-0 items-center justify-center overflow-hidden">
      <div style={{ width: viewport.width * scale, height: viewport.height * scale }}>
        <div className="overflow-hidden rounded-card bg-surface" style={{ width: viewport.width, height: viewport.height, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function ViewportSizeLabel({ viewport }: { viewport: ViewportSize }) {
  return <p className="text-caption text-text-muted">Viewport {viewportLabel(viewport)}</p>;
}
