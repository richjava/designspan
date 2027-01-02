import { X } from "lucide-react";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Badge, Button, IconButton, PanelHeader } from "../design-system";

export interface DeveloperDetails {
  source?: { file: string; line: number };
  canOpen: boolean;
  files: string[];
  diff: string;
  branches: { source: string; current: string };
  refs: { name: string; commit: string }[];
  log: { id: number; summary: string; commit: string; current?: boolean }[];
}

const MIN_HEIGHT = 160;
const DEFAULT_HEIGHT = 224;

export function DeveloperPanel({ details, error, onRestore, onClose }: { details: DeveloperDetails | null; error?: string; onRestore: (revision: number) => void; onClose: () => void }) {
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const drag = useRef<{ startY: number; startHeight: number } | null>(null);

  const clamp = (value: number) => Math.min(Math.max(value, MIN_HEIGHT), Math.round(window.innerHeight * 0.8));

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    drag.current = { startY: event.clientY, startHeight: height };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setHeight(clamp(drag.current.startHeight + (drag.current.startY - event.clientY)));
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return (
    <aside
      id="developer"
      tabIndex={-1}
      aria-label="Developer details"
      className="absolute inset-x-0 bottom-0 z-30 flex flex-col border-t border-border bg-surface shadow-float"
      style={{ height }}
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize developer details"
        aria-valuemin={MIN_HEIGHT}
        aria-valuenow={height}
        tabIndex={0}
        className="absolute inset-x-0 top-0 z-10 h-1.5 cursor-row-resize"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setHeight((value) => clamp(value + 24));
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setHeight((value) => clamp(value - 24));
          }
        }}
      />
      <PanelHeader actions={<IconButton label="Close developer details" onClick={onClose}><X aria-hidden="true" /></IconButton>}>
        Developer details
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-auto px-3 py-2">
        {error && <p className="text-caption text-danger">{error}</p>}
        {!details && !error && <p className="text-caption text-text-muted">Loading…</p>}
        {details && (
          <div className="grid min-h-0 gap-3 md:grid-cols-3">
            <section className="flex min-w-0 flex-col gap-1">
              <h3 className="text-title font-medium">Logs</h3>
              <ol className="flex flex-col gap-0.5">
                {details.log.map((entry) => (
                  <li key={`${entry.id}-${entry.commit}`} className="group/log flex items-center gap-2 text-caption">
                    <code className="shrink-0 font-mono text-text-muted">{entry.commit}</code>
                    <span className="min-w-0 flex-1 truncate">{entry.summary}</span>
                    {!entry.current && (
                      <Button
                        variant="ghost"
                        size="pill"
                        className="opacity-0 group-hover/log:opacity-100 focus-visible:opacity-100"
                        onClick={() => onRestore(entry.id)}
                      >
                        Restore <span className="sr-only">{entry.summary}</span>
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
            </section>
            <section className="flex min-w-0 flex-col gap-1">
              <h3 className="text-title font-medium">Changes</h3>
              <h4 className="text-caption font-medium text-text-muted">Files</h4>
              {details.files.length ? (
                <ul className="font-mono text-caption text-text-muted">
                  {details.files.map((file) => <li key={file}>{file}</li>)}
                </ul>
              ) : (
                <p className="text-caption text-text-muted">No file changes in this selection.</p>
              )}
              <h4 className="mt-2 text-caption font-medium text-text-muted">Diff</h4>
              {details.diff ? (
                <pre className="min-h-0 flex-1 overflow-auto rounded-control bg-surface-hover p-2 font-mono text-caption whitespace-pre-wrap">{details.diff}</pre>
              ) : (
                <p className="text-caption text-text-muted">No diff for this selection.</p>
              )}
            </section>
            <section className="flex min-w-0 flex-col gap-1">
              <h3 className="text-title font-medium">Branches</h3>
              <p className="text-caption text-text-muted">Source and checked-out branch, plus the cockpit refs. This is not a list of recently visited branches.</p>
              <p className="font-mono text-caption">
                <span className="text-text-muted">Source </span>
                {details.branches.source}
              </p>
              <p className="flex items-center gap-2 font-mono text-caption">
                <span className="text-text-muted">Checked out </span>
                {details.branches.current}
                <Badge tone="accent">Current</Badge>
              </p>
              {details.refs.map((ref) => (
                <p key={ref.name} className="font-mono text-caption text-text-muted">{ref.name} {ref.commit}</p>
              ))}
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
