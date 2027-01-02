import type { ArchitectureModel } from "../../core/architecture/types";
import type { LivePreview, PreviewState } from "../../core/previews/types";
import type { ChatState } from "../../agents/contract/types";
import type { DesignState } from "../../core/variations/types";
import type { DesignSystemView } from "../../core/design-system-types";

export interface ProjectState {
  name: string;
  architecture: ArchitectureModel;
  previews: PreviewState[];
  design?: DesignState;
  chat?: ChatState;
  warning?: string;
  designSystem?: DesignSystemView;
  changeRegister?: { foundations: string[]; components: string[]; helpers: string[] };
}

function readToken() {
  const fromHash = new URLSearchParams(location.hash.slice(1)).get("token");
  if (fromHash) {
    sessionStorage.setItem("cockpit-token", fromHash);
    history.replaceState(null, "", location.pathname + location.search);
    return fromHash;
  }
  return sessionStorage.getItem("cockpit-token") ?? "";
}

const token = readToken();
window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#token=")) location.reload();
});

async function request<T>(path: string, method = "GET", payload?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(payload ? { "content-type": "application/json" } : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error ?? res.statusText), { files: body.files as string[] | undefined });
  return body;
}

export const api = {
  project: () => request<ProjectState>("/api/project"),
  refresh: () => request<Omit<ProjectState, "name">>("/api/architecture/refresh", "POST"),
  requestPreviews: (ids: string[], context = "isolated", viewport = "desktop") => request<{ previews: PreviewState[] }>("/api/previews", "POST", { ids, context, viewport }),
  retryPreview: (id: string, context = "isolated", viewport = "desktop") => request<{ previews: PreviewState[] }>("/api/previews/retry", "POST", { id, context, viewport }),
  livePreview: (id: string, context = "isolated") => request<LivePreview>("/api/previews/live", "POST", { id, context }),
  liveSite: () => request<LivePreview>("/api/site/live", "POST"),
  stopLivePreview: () => request<{ ok: true }>("/api/previews/live/stop", "POST"),
  design: <T = unknown>(action: string, payload: object = {}) => request<Omit<ProjectState, "name"> & { result: T }>(`/api/design/${action}`, "POST", payload),
  chat: (payload: object) => request<Omit<ProjectState, "name">>("/api/chat", "POST", payload),
  stopChat: () => request<Omit<ProjectState, "name">>("/api/chat/stop", "POST"),
  continueChat: () => request<Omit<ProjectState, "name">>("/api/chat/continue", "POST"),
  unqueueChat: (id: string) => request<Omit<ProjectState, "name">>("/api/chat/unqueue", "POST", { id }),
  selection: (id: string | null) => request<{ ok: true }>("/api/selection", "POST", { id }),
  view: (view: "app" | "site" | "design-system") => request<{ ok: true; previews: PreviewState[] }>("/api/view", "POST", { view }),
  image: (name: string) => `/api/images/${name}?token=${token}`,
  icon: (file: string) => `/api/icons/${encodeURIComponent(file)}?token=${token}`,
  events(onPreview: (state: PreviewState) => void, onConnect?: () => void, onDesign?: (state: Partial<ProjectState>) => void, onChat?: (state: ChatState) => void) {
    const source = new EventSource(`/api/events?token=${token}`);
    if (onConnect) source.addEventListener("open", onConnect);
    source.addEventListener("preview", (e) => onPreview(JSON.parse((e as MessageEvent).data)));
    if (onDesign) source.addEventListener("design", (e) => onDesign(JSON.parse((e as MessageEvent).data)));
    if (onChat) source.addEventListener("chat", (e) => onChat(JSON.parse((e as MessageEvent).data)));
    return () => source.close();
  },
};
