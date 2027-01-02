import { ImageOff } from "lucide-react";
import type { PreviewState } from "../../core/previews/types";
import { api } from "../app/api";
import { Button } from "../design-system";

interface Props {
  id: string;
  name: string;
  preview?: PreviewState;
  fit?: "contain" | "scale";
  onRetry: (id: string) => Promise<void>;
  onFix?: (id: string) => Promise<void>;
}

const needsAgent = (reason?: string) => !!reason && /harness|sample parameters|needs a preview/i.test(reason);

export function PreviewImage({ id, name, preview, fit = "contain", onRetry, onFix }: Props) {
  if (preview?.image && preview.status !== "failed") {
    return (
      <div className="relative size-full">
        <img
          key={preview.image}
          src={api.image(preview.image)}
          alt={`Preview of ${name}`}
          draggable={false}
          className={fit === "scale" ? "preview-reveal size-full object-scale-down p-2" : "preview-reveal size-full object-contain object-top"}
        />
        {(preview.status === "pending" || preview.stale) && <div role="status" aria-label={`Updating preview of ${name}`} className="preview-loading absolute inset-0 opacity-50" />}
      </div>
    );
  }
  if (preview?.status === "failed") {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-text-muted">
        <ImageOff aria-hidden="true" className="size-4" />
        <p className="line-clamp-3 text-caption" title={preview.reason}>{preview.reason}</p>
        <div className="flex flex-wrap justify-center gap-1">
          <Button variant="ghost" aria-label={`Retry preview of ${name}`} className="nodrag" onClick={(e) => { e.stopPropagation(); return onRetry(id); }}>Retry</Button>
          {onFix && needsAgent(preview.reason) && (
            <Button variant="ghost" aria-label={`Fix preview of ${name}`} className="nodrag" onClick={(e) => { e.stopPropagation(); return onFix(id); }}>Fix preview</Button>
          )}
        </div>
      </div>
    );
  }
  return <div role="status" aria-label={`Loading preview of ${name}`} className="preview-loading size-full" />;
}
