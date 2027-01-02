import { useCallback, useEffect, useRef, useState } from "react";
import { previewKey, type PreviewContext } from "../../core/previews/context";
import type { PreviewState } from "../../core/previews/types";
import { DEFAULT_VIEWPORT, viewportId, type ViewportSize } from "../../core/previews/viewport";
import { api, type ProjectState } from "./api";

export type Previews = Record<string, PreviewState>;

const keyOf = (preview: PreviewState) => previewKey(preview.nodeId, preview.context ?? "isolated", preview.viewport ?? DEFAULT_VIEWPORT);

export function mergePreviews(prev: Previews, list: PreviewState[] = []): Previews {
  const next = { ...prev };
  for (const p of list) {
    const key = keyOf(p);
    const old = next[key];
    if (old && old.revision === p.revision && old.status !== "pending" && p.status === "pending") continue;
    next[key] = p;
  }
  return next;
}

export function usePreviews(onDesign: (state: Partial<ProjectState>) => void, onChat?: (state: NonNullable<ProjectState["chat"]>) => void) {
  const [previews, setPreviews] = useState<Previews>({});
  const requested = useRef(new Set<string>());
  const latest = useRef(previews);
  latest.current = previews;

  const merge = useCallback((list?: PreviewState[]) => setPreviews((prev) => mergePreviews(prev, list)), []);

  const reset = useCallback((list: PreviewState[] = []) => {
    requested.current.clear();
    setPreviews(mergePreviews({}, list));
  }, []);

  useEffect(
    () =>
      api.events(
        (p) => setPreviews((prev) => ({ ...prev, [keyOf(p)]: p })),
        () =>
          api.project().then((p) => {
            merge(p.previews);
            onDesign(p);
          }, () => {}),
        onDesign,
        onChat,
      ),
    [merge, onDesign, onChat],
  );

  const request = useCallback(
    (ids: string[], context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) => {
      const missing = ids.filter((id) => {
        const key = previewKey(id, context, viewport);
        const current = latest.current[key];
        return (!current || current.stale) && !requested.current.has(key);
      });
      if (!missing.length) return;
      for (const id of missing) requested.current.add(previewKey(id, context, viewport));
      api.requestPreviews(missing, context, viewportId(viewport)).then(
        (r) => merge(r.previews),
        () => missing.forEach((id) => requested.current.delete(previewKey(id, context, viewport))),
      );
    },
    [merge],
  );

  const retry = useCallback(
    async (id: string, context: PreviewContext = "isolated", viewport: ViewportSize = DEFAULT_VIEWPORT) => {
      const key = previewKey(id, context, viewport);
      const old = latest.current[key];
      if (old) setPreviews((prev) => ({ ...prev, [key]: { nodeId: id, context, viewport, status: "pending", revision: old.revision } }));
      try {
        merge((await api.retryPreview(id, context, viewportId(viewport))).previews);
      } catch {
        if (old) setPreviews((prev) => ({ ...prev, [key]: old }));
      }
    },
    [merge],
  );

  return { previews, merge, reset, request, retry };
}
