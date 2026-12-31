import type { DecisionRecord } from "../../core/variations/types";
import { Badge, Button, Collapsible } from "../design-system";
import { api } from "../app/api";

interface Props {
  records: DecisionRecord[];
  onCapture: (title: string, image: string) => void;
}

export function DecisionHistory({ records, onCapture }: Props) {
  if (!records.length) return null;
  return (
    <Collapsible title="Past explorations" count={records.length}>
      {records.map((record) => (
        <section key={record.id} className="flex flex-col gap-1">
          <p className="text-caption text-text-muted">{record.brief}</p>
          <p className="text-caption">{record.outcome}</p>
          {record.variations.map((variation) => {
            const title = `${variation.letter}: ${variation.name}`;
            return (
              <div key={variation.id} className="flex items-start gap-2">
                {variation.capture ? (
                  <Button
                    variant="ghost"
                    className="h-10 w-14 shrink-0 overflow-hidden rounded-card border border-border bg-canvas p-0"
                    aria-label={`Preview of ${title}`}
                    onClick={() => onCapture(title, variation.capture!)}
                  >
                    <img src={api.image(variation.capture)} alt="" className="size-full object-cover object-top-left" />
                  </Button>
                ) : (
                  <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-card border border-border bg-canvas text-caption text-text-muted">—</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-caption">
                    <span className="truncate">{title}</span>
                    {record.chosenId === variation.id && <Badge tone="accent">Chosen</Badge>}
                  </p>
                  {variation.report && <p className="text-caption text-text-muted">{variation.report}</p>}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </Collapsible>
  );
}
