import type { RevisionHistory as History } from "../../core/variations/types";
import { Badge, Button, Collapsible } from "../design-system";

interface Props {
  history: History | null;
  onPreview: (revision: number, summary: string) => void;
  onRestore: (revision: number) => void;
  onRestoreVariation: (id: string) => void;
  onPreviewVariation?: (id: string, title: string) => void;
  onDiscardVariation?: (id: string) => void;
}

export function RevisionHistory({ history, onPreview, onRestore, onRestoreVariation, onPreviewVariation, onDiscardVariation }: Props) {
  const discarded = history?.discarded ?? [];
  const archived = history?.archived ?? [];
  if (!history || (!history.revisions.length && !discarded.length && !archived.length)) return null;
  const count = history.revisions.length + archived.length + discarded.length;
  return (
    <Collapsible title="History" count={count}>
      {history.revisions.length > 0 && (
        <ol className="flex flex-col gap-1">
          {history.revisions.map((revision) => (
            <li key={revision.id} className="flex items-center gap-1">
              <Button
                variant="ghost"
                className="min-w-0 flex-1 justify-start px-1.5 font-normal"
                aria-label={`Preview ${revision.summary}`}
                title={revision.summary}
                onClick={() => onPreview(revision.id, revision.summary)}
              >
                <span className="truncate">{revision.summary}</span>
              </Button>
              {revision.current && <Badge tone="accent">Current</Badge>}
              {revision.abandoned && !revision.current && <span className="shrink-0 text-caption text-text-muted">Earlier path</span>}
              {!revision.current && (
                <Button variant="ghost" size="badge" onClick={() => onRestore(revision.id)}>Restore</Button>
              )}
            </li>
          ))}
        </ol>
      )}
      {archived.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-caption text-text-muted">Archived variations</p>
          {archived.map((variation) => {
            const title = `${variation.letter}: ${variation.name}`;
            return (
              <div key={variation.id} className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className="min-w-0 flex-1 justify-start px-1.5 font-normal"
                  aria-label={`Preview ${title}`}
                  title={title}
                  onClick={() => onPreviewVariation?.(variation.id, title)}
                >
                  <span className="truncate text-caption">{title}</span>
                </Button>
                <Button variant="ghost" size="badge" aria-label={`Restore ${title}`} onClick={() => onRestoreVariation(variation.id)}>Restore</Button>
                {onDiscardVariation && (
                  <Button variant="ghost" size="badge" aria-label={`Discard ${title}`} onClick={() => onDiscardVariation(variation.id)}>Discard</Button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {discarded.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-caption text-text-muted">Discarded variations</p>
          {discarded.map((variation) => {
            const title = `${variation.letter}: ${variation.name}`;
            return (
              <div key={variation.id} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-caption">{title}</span>
                <Button variant="ghost" size="badge" aria-label={`Restore ${title}`} onClick={() => onRestoreVariation(variation.id)}>Restore</Button>
              </div>
            );
          })}
        </div>
      )}
    </Collapsible>
  );
}
