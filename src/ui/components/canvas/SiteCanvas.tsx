import { useEffect, useRef, useState } from "react";
import type { LivePreview } from "../../../core/previews/types";
import { api } from "../../app/api";
import { Button } from "../../design-system";

function siteSrc(base: string, path: string) {
  return new URL(path, base.endsWith("/") ? base : `${base}/`).href;
}

function accentColour() {
  const probe = document.createElement("span");
  probe.style.color = "var(--accent)";
  document.body.appendChild(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}

export function SiteCanvas({ path, revision, selected, definitionId }: { path: string; revision: string; selected: string | null; definitionId?: string }) {
  const [live, setLive] = useState<LivePreview | null>(null);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLive(null);
    setError(undefined);
    api.liveSite().then(
      (next) => {
        if (!cancelled) setLive(next);
      },
      (next: Error) => {
        if (!cancelled) setError(next.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [revision, attempt]);

  const reason = live?.reason ?? error;
  const src = live?.url ? siteSrc(live.url, path) : undefined;

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe || !src) return;
    const send = () => {
      iframe.contentWindow?.postMessage(
        { type: "cockpit-site-scope", id: selected && selected !== "app" ? selected : null, definitionId: definitionId ?? null, color: accentColour() },
        new URL(src).origin,
      );
    };
    iframe.addEventListener("load", send);
    send();
    const theme = new MutationObserver(send);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-color-scheme", "class"] });
    return () => {
      iframe.removeEventListener("load", send);
      theme.disconnect();
    };
  }, [src, selected, definitionId, revision, attempt]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      {src ? (
        <iframe ref={frame} key={`${revision}:${path}:${attempt}`} title="Site" src={src} className="size-full border-0 bg-surface" referrerPolicy="no-referrer" />
      ) : reason ? (
        <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-text-muted">
          <p className="text-caption">{reason}</p>
          <Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>Retry</Button>
        </div>
      ) : (
        <div className="flex size-full items-center justify-center text-text-muted">Starting the site…</div>
      )}
    </div>
  );
}
