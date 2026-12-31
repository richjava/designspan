import { Button, IconButton, PanelHeader } from "../design-system";
import { X } from "lucide-react";

export interface DeveloperDetails {
  source?: { file: string; line: number };
  canOpen: boolean;
  files: string[];
  diff: string;
  branches: { source: string; current: string };
  refs: { name: string; commit: string }[];
  log: { summary: string; commit: string }[];
}

export function DeveloperPanel({ details, error, onOpen, onClose }: { details: DeveloperDetails | null; error?: string; onOpen: () => void; onClose: () => void }) {
  return (
    <aside id="developer" tabIndex={-1} aria-label="Developer details" className="flex h-56 shrink-0 flex-col border-t border-border bg-surface">
      <PanelHeader actions={<IconButton label="Close developer details" onClick={onClose}><X aria-hidden="true" /></IconButton>}>
        Developer details
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-auto px-3 py-2">
        {error && <p className="text-caption text-danger">{error}</p>}
        {!details && !error && <p className="text-caption text-text-muted">Loading…</p>}
        {details && (
          <div className="grid gap-3 md:grid-cols-2">
            <section className="flex flex-col gap-1">
              <h3 className="text-label font-medium">Source</h3>
              {details.source ? (
                <div className="flex items-center gap-2">
                  <code className="font-mono text-caption text-text-muted">{details.source.file}:{details.source.line}</code>
                  {details.canOpen && <Button variant="ghost" onClick={onOpen}>Open in editor</Button>}
                </div>
              ) : (
                <p className="text-caption text-text-muted">Select a node to see its source file.</p>
              )}
              <h3 className="mt-2 text-label font-medium">Branches</h3>
              <p className="font-mono text-caption text-text-muted">Source {details.branches.source}</p>
              <p className="font-mono text-caption text-text-muted">Checked out {details.branches.current}</p>
              {details.refs.map((ref) => (
                <p key={ref.name} className="font-mono text-caption text-text-muted">{ref.name} {ref.commit}</p>
              ))}
            </section>
            <section className="flex min-w-0 flex-col gap-1">
              <h3 className="text-label font-medium">Changes</h3>
              {details.files.length ? (
                <ul className="font-mono text-caption text-text-muted">
                  {details.files.map((file) => <li key={file}>{file}</li>)}
                </ul>
              ) : (
                <p className="text-caption text-text-muted">No file changes in this selection.</p>
              )}
              {details.diff && <pre className="max-h-28 overflow-auto rounded-control bg-surface-hover p-2 font-mono text-caption whitespace-pre-wrap">{details.diff}</pre>}
              <h3 className="mt-2 text-label font-medium">Log</h3>
              <ol className="flex flex-col gap-0.5">
                {details.log.map((entry) => (
                  <li key={`${entry.commit}-${entry.summary}`} className="flex gap-2 text-caption">
                    <code className="shrink-0 font-mono text-text-muted">{entry.commit}</code>
                    <span>{entry.summary}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
