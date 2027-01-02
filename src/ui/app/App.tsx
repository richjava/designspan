import { Check, Code2, Keyboard, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Redo2, RefreshCw, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { definitionUsages, otherUsages, usagePath } from "../../core/architecture/shared";
import type { ArchitectureModel } from "../../core/architecture/types";
import type { ChatState } from "../../agents/contract/types";
import { previewKey, type PreviewContext } from "../../core/previews/context";
import { DEFAULT_VIEWPORT, type ViewportSize } from "../../core/previews/viewport";
import { fixApplyFailureMessage } from "../../core/apply-failure";
import { variationKey, type ApplyOptions, type ApplyResult, type DesignState, type RevisionHistory, type VariationView } from "../../core/variations/types";
import { nodeStateLabel } from "../../core/variations/states";
import { ApplyDialog, type ApplyPrompt } from "../components/ApplyDialog";
import { Canvas } from "../components/canvas/Canvas";
import { DesignSystemCanvas } from "../components/canvas/DesignSystemCanvas";
import { SiteCanvas } from "../components/canvas/SiteCanvas";
import { sitePath } from "./site-path";
import { DesignSystemTree } from "../components/DesignSystemTree";
import { containerTrail, fallbackDesignSystemView, findContainer, isDesignSystemId, type DesignSystemView } from "../../core/design-system-types";
import { ancestors, defaultExpanded, variationCounts } from "../components/canvas/layout";
import { variationLabel, type VariationActions } from "../components/canvas/VariationCard";
import { ChatPanel } from "../components/ChatPanel";
import { DeveloperPanel, type DeveloperDetails } from "../components/DeveloperPanel";
import { OutlineSearch } from "../components/OutlineSearch";
import { OutlineTree } from "../components/OutlineTree";
import { PreviewOverlay } from "../components/PreviewOverlay";
import { ShortcutSheet } from "../components/ShortcutSheet";
import { ThemeSwitch } from "../components/ThemeSwitch";
import { Badge, Button, createResizableController, IconButton, notify, Panel, PanelHandle, PanelHeader, Panels, SegmentedControl, SidebarBody, SidebarRail, Toasts } from "../design-system";
import { api, type ProjectState } from "./api";
import { usePreviews } from "./previews";
import { readView, savedCanvasView, writeView, type CanvasView } from "./view-state";
import logo from "../assets/logo.png";
import logoDark from "../assets/logo-dark.png";

const NONE: VariationView[] = [];
const EMPTY: string[] = [];
const newerChat = (prev: ChatState | null, next: ChatState) => (prev?.seq != null && next.seq != null && next.seq < prev.seq ? prev : next);

export function App() {
  const [name, setName] = useState("");
  const [model, setModel] = useState<ArchitectureModel | null>(null);
  const [design, setDesign] = useState<DesignState | null>(null);
  const [chat, setChat] = useState<ChatState | null>(null);
  const [warning, setWarning] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [canvasView, setCanvasView] = useState<CanvasView>("app");
  const [viewReady, setViewReady] = useState(false);
  const [designSystem, setDesignSystem] = useState<DesignSystemView>(fallbackDesignSystemView());
  const appSelected = useRef<string | null>(null);
  const dsSelected = useRef<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [collapsedVariations, setCollapsedVariations] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [historyCapture, setHistoryCapture] = useState<{ title: string; image: string } | null>(null);
  const [previewContext, setPreviewContext] = useState<PreviewContext>("isolated");
  const [previewViewport, setPreviewViewport] = useState<ViewportSize>(DEFAULT_VIEWPORT);
  const [shortcuts, setShortcuts] = useState(false);
  const [developer, setDeveloper] = useState(false);
  const [details, setDetails] = useState<DeveloperDetails | null>(null);
  const [detailsError, setDetailsError] = useState<string>();
  const [revisionHistory, setRevisionHistory] = useState<RevisionHistory | null>(null);
  const [busy, setBusy] = useState(0);
  const [prompt, setPrompt] = useState<{ result: ApplyPrompt; options: ApplyOptions } | null>(null);
  const revision = useRef<string | undefined>(undefined);
  const previewsRef = useRef<ReturnType<typeof usePreviews>>(null);
  const shortcutReturn = useRef<HTMLElement | null>(null);
  const panels = useMemo(() => createResizableController(), []);
  const [sidebars, setSidebars] = useState({ outline: false, chat: false });
  const syncSidebars = useCallback(() => {
    const collapsed = (id: string) => document.getElementById(id)?.hasAttribute("data-collapsed") || panels.isCollapsed(id);
    setSidebars({ outline: collapsed("outline"), chat: collapsed("chat-panel") });
  }, [panels]);
  const reveal = useCallback((panel: string, id: string) => {
    if (panels.isCollapsed(panel) || document.getElementById(panel)?.hasAttribute("data-collapsed")) panels.expand(panel);
    syncSidebars();
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }, [panels, syncSidebars]);
  useEffect(() => {
    const sync = () => syncSidebars();
    const observer = new MutationObserver(sync);
    const watch = () => {
      for (const id of ["outline", "chat-panel"]) {
        const el = document.getElementById(id);
        if (el) observer.observe(el, { attributes: true, attributeFilter: ["data-collapsed"] });
      }
      sync();
    };
    watch();
    const frame = requestAnimationFrame(watch);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [model, syncSidebars]);

  const receive = useCallback((state: Partial<ProjectState>) => {
    if (!state.design) return;
    const moved = revision.current !== undefined && revision.current !== state.design.revision;
    revision.current = state.design.revision;
    if (moved && state.architecture) previewsRef.current?.reset(state.previews);
    else previewsRef.current?.merge(state.previews);
    if (state.architecture) {
      setModel((prev) => (prev && sameArchitecture(prev, state.architecture!) ? prev : state.architecture!));
      setSelected((id) => {
        if (!id || state.architecture!.nodes[id] || isDesignSystemId(id)) return id;
        return state.design?.variations.some((item) => variationKey(item.id) === id) ? id : null;
      });
    }
    if (state.designSystem) setDesignSystem(state.designSystem);
    setDesign(state.design);
    if (state.chat) setChat((prev) => newerChat(prev, state.chat!));
    setWarning(state.warning);
  }, []);

  const receiveChat = useCallback((next: ChatState) => {
    setChat((prev) => newerChat(prev, next));
    if (next.focus) selectRef.current?.(next.focus);
  }, []);
  const selectRef = useRef<(id: string | null) => void>(null);
  const previewsApi = usePreviews(receive, receiveChat);
  previewsRef.current = previewsApi;
  const { previews, reset, request, retry } = previewsApi;

  useEffect(() => {
    if (!chat?.running) return;
    const timer = window.setInterval(() => {
      void api.project().then(receive, () => {});
    }, 2000);
    return () => window.clearInterval(timer);
  }, [chat?.running, receive]);

  useEffect(() => {
    api.project().then(
      (p) => {
        const saved = readView(p.name);
        setName(p.name);
        setModel(p.architecture);
        if (p.designSystem) setDesignSystem(p.designSystem);
        setExpanded(saved.expanded ? new Set(saved.expanded) : defaultExpanded(p.architecture));
        setCollapsedVariations(new Set(saved.collapsedVariations));
        setCanvasView(savedCanvasView(saved.canvasView));
        setViewReady(true);
        previewsRef.current?.merge(p.previews);
        revision.current = p.design?.revision;
        setDesign(p.design ?? null);
        setChat((prev) => (p.chat ? newerChat(prev, p.chat) : prev));
        setWarning(p.warning);
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  useEffect(() => {
    if (model) writeView(name, { expanded: [...expanded], collapsedVariations: [...collapsedVariations] });
  }, [model, name, expanded, collapsedVariations]);

  useEffect(() => {
    if (viewReady && name) writeView(name, { canvasView });
  }, [viewReady, name, canvasView]);

  useEffect(() => {
    void api.selection(selected).catch(() => {});
  }, [selected]);

  useEffect(() => {
    if (!viewReady) return;
    void api.view(canvasView).then((result) => previewsRef.current?.merge(result.previews), () => {});
  }, [viewReady, canvasView]);

  const variations = design?.variations ?? NONE;
  const shownVariations = chat?.running ? variations.map((item) => (item.outOfScope.length ? { ...item, outOfScope: [] } : item)) : variations;
  const findVariation = (key: string | null) => variations.find((v) => variationKey(v.id) === key);
  const variation = findVariation(selected);
  const architectureId = selected && model?.nodes[selected] && !selected.startsWith("ds:") ? selected : null;
  const nodeId = canvasView === "app" ? (variation?.nodeId ?? architectureId) : canvasView === "site" ? architectureId : null;

  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!design) return;
    const before = seen.current;
    seen.current = new Set(variations.map((v) => v.id));
    if (!before) return;
    const added = variations.filter((v) => !before.has(v.id)).map((v) => v.nodeId);
    if (added.length) setCollapsedVariations((prev) => (added.some((id) => prev.has(id)) ? new Set([...prev].filter((id) => !added.includes(id))) : prev));
  }, [design, variations]);

  const counts = useMemo(() => (model ? variationCounts(model, variations) : { own: {}, inside: {} }), [model, variations]);

  useEffect(() => {
    if (!model || !selected || canvasView === "design-system") return;
    const target = variations.find((v) => variationKey(v.id) === selected)?.nodeId ?? selected;
    if (!model.nodes[target] || target.startsWith("ds:")) return;
    const parents = [target, ...otherUsages(model, target).map((node) => node.id)].flatMap((id) => ancestors(model, id).filter((p) => p !== model.rootId));
    setExpanded((prev) => (parents.every((p) => prev.has(p)) ? prev : new Set([...prev, ...parents])));
  }, [model, selected, variations, canvasView]);

  const select = useCallback(
    (id: string | null) => {
      setSelected(id);
      const target = variations.find((v) => variationKey(v.id) === id)?.nodeId ?? id;
      if (target && model && !isDesignSystemId(target)) {
        const parents = [target, ...otherUsages(model, target).map((node) => node.id)].flatMap((nodeId) => ancestors(model, nodeId).filter((p) => p !== model.rootId));
        setExpanded((prev) => (parents.every((p) => prev.has(p)) ? prev : new Set([...prev, ...parents])));
      }
    },
    [model, variations],
  );
  selectRef.current = select;

  const toggle = useCallback(
    (id: string) => {
      if (model && nodeId && expanded.has(id) && ancestors(model, nodeId).includes(id)) setSelected(id);
      setExpanded((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    [model, nodeId, expanded],
  );

  const toggleVariations = useCallback(
    (id: string) => {
      if (variation?.nodeId === id) setSelected(id);
      setCollapsedVariations((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    [variation],
  );

  const act = useCallback(
    async <T,>(action: string, payload: object = {}): Promise<T | undefined> => {
      setBusy((n) => n + 1);
      try {
        const res = await api.design<T>(action, payload);
        receive(res);
        return res.result;
      } catch (e) {
        const err = e as Error & { files?: string[] };
        notify(err.message, { error: true, description: err.files?.join(", ") || undefined });
      } finally {
        setBusy((n) => n - 1);
      }
    },
    [receive],
  );

  const undoTarget = variation?.id;
  const history = variation?.history ?? design?.history;
  const undo = useCallback(() => act("undo", { target: undoTarget }), [act, undoTarget]);
  const redo = useCallback(() => act("redo", { target: undoTarget }), [act, undoTarget]);

  const actions = useMemo<VariationActions>(() => {
    const label = (id: string) => {
      const v = variations.find((x) => x.id === id);
      if (v) return variationLabel(v);
      const kept = [...(revisionHistory?.archived ?? []), ...(revisionHistory?.discarded ?? [])].find((item) => item.id === id);
      return kept ? `${kept.letter}: ${kept.name}` : "variation";
    };
    const leave = (id: string) => {
      const v = variations.find((x) => x.id === id);
      if (v) setSelected((s) => (s === variationKey(id) ? v.nodeId : s));
    };
    return {
      choose: async (id) => {
        const v = variations.find((x) => x.id === id);
        if (!(await act("choose", { id }))) return;
        if (v) setSelected(v.nodeId);
        const chosen = revision.current;
        notify(`Chose ${label(id)}`, { action: { label: "Undo", run: () => (revision.current === chosen ? act("undo") : undefined) } });
      },
      discard: async (id) => {
        if (!(await act("discard", { id }))) return;
        leave(id);
        notify(`Discarded ${label(id)}`, { action: { label: "Undo", run: () => act("restore", { id }) } });
      },
      archive: async (id) => {
        if (!(await act("archive", { id }))) return;
        leave(id);
        notify(`Archived ${label(id)}`, { action: { label: "Undo", run: () => act("restore", { id }) } });
      },
      duplicate: async (id) => {
        const copy = await act<{ id: string }>("duplicate", { id });
        if (copy) setSelected(variationKey(copy.id));
      },
      retry: async (id) => {
        await act("retry", { id });
      },
    };
  }, [act, variations, revisionHistory]);

  const apply = async (options: ApplyOptions = {}) => {
    const merged = { ...prompt?.options, ...options };
    const result = await act<ApplyResult>("apply", merged);
    if (!result || result.status === "nothing") return setPrompt(null);
    if (result.status === "applied") {
      setPrompt(null);
      notify(`Committed to ${result.branch}`, { description: `${result.changes} design ${result.changes === 1 ? "change" : "changes"} saved.` });
      return;
    }
    setPrompt({ result, options: merged });
  };

  const libraryPreview = (id: string | null) => findContainer(designSystem, id)?.kind === "component";
  const canEnlarge = (id: string | null) => {
    if (!id || canvasView === "site") return false;
    const item = findVariation(id);
    if (item) return item.status !== "failed";
    if (libraryPreview(id)) return true;
    if (isDesignSystemId(id)) return false;
    return !!model?.nodes[id];
  };
  const focusCard = (id: string | null) => {
    if (!id) return;
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"], [data-container="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }));
  };

  const openShortcuts = () => {
    shortcutReturn.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShortcuts(true);
  };

  const closeShortcuts = () => {
    setShortcuts(false);
    const restore = shortcutReturn.current;
    shortcutReturn.current = null;
    requestAnimationFrame(() => restore?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !e.altKey && !e.shiftKey && !e.repeat && !prompt) {
        e.preventDefault();
        if (shortcuts) closeShortcuts();
        const outlineCollapsed = document.getElementById("outline")?.hasAttribute("data-collapsed") || panels.isCollapsed("outline");
        if (outlineCollapsed) {
          panels.expand("outline");
          syncSidebars();
          requestAnimationFrame(() => {
            const input = document.querySelector<HTMLInputElement>('[aria-label="Search nodes"], [aria-label="Search containers"]');
            input?.focus();
            input?.select();
          });
        } else {
          const input = document.querySelector<HTMLInputElement>('[aria-label="Search nodes"], [aria-label="Search containers"]');
          input?.focus();
          input?.select();
        }
        return;
      }
      if (target.closest("input, textarea, [contenteditable=true]") || prompt) return;
      const help = e.key === "?" || (e.key === "/" && e.shiftKey);
      if (help && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
        e.preventDefault();
        if (shortcuts) closeShortcuts();
        else openShortcuts();
        return;
      }
      if (shortcuts) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey ? history?.canRedo : history?.canUndo) void (e.shiftKey ? redo() : undo());
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !target.closest("button, a, [role=button], [role=treeitem]")) {
        const collapsed = document.getElementById("chat-panel")?.hasAttribute("data-collapsed") || panels.isCollapsed("chat-panel");
        if (collapsed) {
          panels.expand("chat-panel");
          syncSidebars();
        }
        const input = document.querySelector<HTMLTextAreaElement>('[aria-label="Design request"]');
        if (collapsed) {
          e.preventDefault();
          requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[aria-label="Design request"]')?.focus());
        } else if (input && !input.disabled) {
          e.preventDefault();
          input.focus();
        }
        return;
      }
      if (e.key === "Escape" && (open || historyCapture) && !target.closest("input, textarea, [contenteditable=true]")) {
        e.preventDefault();
        const restore = open ?? selected;
        setOpen(null);
        setHistoryCapture(null);
        setPreviewContext("isolated");
        setPreviewViewport(DEFAULT_VIEWPORT);
        void api.stopLivePreview().catch(() => {});
        focusCard(restore);
        return;
      }
      if (open && (e.key === "ArrowLeft" || e.key === "ArrowRight") && target.closest("[data-canvas-overlay]")) {
        const base = findVariation(open)?.nodeId ?? open;
        const group = [base, ...variations.filter((v) => v.nodeId === base && (v.status !== "failed" || variationKey(v.id) === open)).map((v) => variationKey(v.id))];
        const next = group[group.indexOf(open) + (e.key === "ArrowRight" ? 1 : -1)];
        if (next) {
          e.preventDefault();
          select(next);
          setOpen(next);
          request([next], previewContext, previewViewport);
        }
        return;
      }
      if (e.key !== " " || e.repeat) return;
      if (open || historyCapture) {
        if (target.closest("button") && target.getAttribute("aria-label") !== "Close") return;
        e.preventDefault();
        const restore = open ?? selected;
        setOpen(null);
        setHistoryCapture(null);
        setPreviewContext("isolated");
        setPreviewViewport(DEFAULT_VIEWPORT);
        focusCard(restore);
        return;
      }
      if (!canEnlarge(selected) || target.closest("button, [role=radio], [role=separator]")) return;
      e.preventDefault();
      setPreviewContext("isolated");
      setPreviewViewport(DEFAULT_VIEWPORT);
      setOpen(selected);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  useEffect(() => {
    if (!open || historyCapture || !selected || selected === open) return;
    if (!canEnlarge(selected)) {
      setOpen(null);
      setPreviewContext("isolated");
      setPreviewViewport(DEFAULT_VIEWPORT);
      void api.stopLivePreview().catch(() => {});
      return;
    }
    setOpen(selected);
    request([selected], previewContext, previewViewport);
  }, [selected]);

  useEffect(() => {
    if (!developer) return;
    let cancelled = false;
    setDetailsError(undefined);
    void api.design<DeveloperDetails>("details", { id: selected }).then(
      (res) => {
        if (!cancelled) setDetails(res.result);
      },
      (e: Error) => {
        if (!cancelled) setDetailsError(e.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [developer, selected, design?.revision]);

  useEffect(() => {
    let cancelled = false;
    void api.design<RevisionHistory>("history", { id: selected }).then(
      (res) => {
        if (!cancelled) setRevisionHistory(res.result ?? null);
      },
      () => {
        if (!cancelled) setRevisionHistory(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [selected, design?.revision, design?.variations]);

  const refresh = async () => {
    try {
      const next = await api.refresh();
      reset(next.previews);
      setModel(next.architecture);
      if (next.designSystem) setDesignSystem(next.designSystem);
      revision.current = next.design?.revision;
      setDesign(next.design ?? null);
      setChat((prev) => (next.chat ? newerChat(prev, next.chat) : prev));
      setWarning(next.warning);
      if (selected && !isDesignSystemId(selected) && !next.architecture.nodes[selected] && !findVariation(selected)) setSelected(null);
    } catch (e) {
      notify((e as Error).message, { error: true });
    }
  };

  if (error) return <Centered>{error === "Unauthorized" ? "Open the cockpit from the link printed in your terminal." : error}</Centered>;
  if (!model) return <Centered>Loading…</Centered>;

  const node = nodeId ? model.nodes[nodeId] : undefined;
  const opened = findVariation(open);
  const openContainer = open ? findContainer(designSystem, open) : null;
  const openTitle = opened ? variationLabel(opened) : (open && (model.nodes[open]?.name || (openContainer?.kind === "component" ? openContainer.label : ""))) || "";
  const trail = node ? [...ancestors(model, node.id).reverse().filter((id) => id !== model.rootId), node.id] : [];
  const dsTrail = canvasView === "design-system" ? containerTrail(designSystem, selected) : [];
  const scopeParts = canvasView === "design-system"
    ? [
        { id: "ds:", label: "Design system" },
        ...dsTrail.map((item) => ({ id: item.id, label: item.label })),
      ]
    : [
        ...trail.map((id) => ({ id, label: model.nodes[id]!.name })),
        ...(variation ? [{ id: variationKey(variation.id), label: variationLabel(variation) }] : []),
      ];
  const usageParts = nodeId ? otherUsages(model, nodeId).map((usage) => ({ id: usage.id, label: usagePath(model, usage.id) })) : [];
  const workingIds = [...new Set([...(design?.editing ?? EMPTY), ...(chat?.working ?? EMPTY)])];
  const workingNodes = new Set(workingIds.map((id) => findVariation(id)?.nodeId ?? id));
  for (const v of variations) if (v.status === "building") workingNodes.add(v.nodeId);
  const unavailable = new Set(Object.values(previews).filter((p) => p.status === "failed" && (p.context ?? "isolated") === "isolated" && model.nodes[p.nodeId]).map((p) => p.nodeId));
  const openNodeId = historyCapture ? nodeId : (opened?.nodeId ?? (open && (model.nodes[open] || libraryPreview(open)) ? open : null));
  const decisionNodes = new Set(nodeId ? definitionUsages(model, nodeId).map((usage) => usage.id) : []);
  const nodeDecisions = (design?.decisions ?? []).filter((record) => decisionNodes.has(record.nodeId));
  const saving = busy > 0 || workingIds.length > 0 || !!chat?.running;
  const updatingPreviews = Object.values(previews).some((preview) => preview.status === "pending");

  const fixPreview = async (id: string) => {
    const target = findVariation(id);
    select(id);
    const next = await api.chat({ message: "Fix the preview of this.", scope: target ? variationKey(target.id) : id });
    receive(next);
    if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
  };

  const fixCommit = async (message: string) => {
    setPrompt(null);
    const collapsed = document.getElementById("chat-panel")?.hasAttribute("data-collapsed") || panels.isCollapsed("chat-panel");
    if (collapsed) {
      panels.expand("chat-panel");
      syncSidebars();
    }
    const next = await api.chat({ message: fixApplyFailureMessage(message), scope: null });
    receive(next);
    if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <nav aria-label="Skip" className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:top-topbar focus-within:left-2 focus-within:z-50 focus-within:flex focus-within:gap-1 focus-within:rounded-card focus-within:border focus-within:border-border focus-within:bg-surface focus-within:p-1">
        {([
          ["architecture", "Navigator"],
          ["canvas", "Canvas"],
          ["chat", "Chat"],
          ...(developer ? [["developer", "Developer details"] as const] : []),
        ] as const).map(([id, label]) => (
          <a
            key={id}
            className="rounded-control px-2 py-1 text-text"
            href={`#${id}`}
            onClick={(e) => {
              e.preventDefault();
              if (id === "architecture") reveal("outline", id);
              else if (id === "chat") reveal("chat-panel", id);
              else document.getElementById(id)?.focus();
            }}
          >
            {label}
          </a>
        ))}
      </nav>
      <header className="flex h-topbar shrink-0 items-center gap-3 border-b border-border px-3">
        <span className="hidden shrink-0 items-center lg:inline-flex">
          <img src={logo} alt="Designspan" className="cockpit-logo cockpit-logo-light h-control-compact w-auto" />
          <img src={logoDark} alt="Designspan" className="cockpit-logo cockpit-logo-dark h-control-compact w-auto" />
        </span>
        <h1 className="min-w-0 truncate text-title font-semibold">{name}</h1>
        <SegmentedControl
          label="Canvas view"
          value={canvasView}
          onChange={(next: CanvasView) => {
            if (canvasView === "design-system") dsSelected.current = selected;
            else appSelected.current = selected;
            setCanvasView(next);
            if (next === "design-system") setSelected(dsSelected.current);
            else {
              const keep = appSelected.current;
              const chosen = variations.find((item) => variationKey(item.id) === keep);
              setSelected(next === "site" && chosen ? chosen.nodeId : keep);
            }
            setOpen(null);
          }}
          options={[{ value: "app", label: "App" }, { value: "design-system", label: "Design system" }, { value: "site", label: "Site" }]}
        />
        <div className="flex gap-0.5">
          <IconButton label={history?.undoLabel ? `Undo ${history.undoLabel}` : "Undo"} disabled={!history?.canUndo} onClick={undo}><Undo2 aria-hidden="true" /></IconButton>
          <IconButton label={history?.redoLabel ? `Redo ${history.redoLabel}` : "Redo"} disabled={!history?.canRedo} onClick={redo}><Redo2 aria-hidden="true" /></IconButton>
        </div>
        {design && (
          <Button variant="primary" disabled={!design.pending} tooltip={`Commit to ${design.branch}`} onClick={() => apply()}>
            <Check aria-hidden="true" />
            Commit
            {design.pending > 0 && <span className="opacity-80">({design.pending})</span>}
          </Button>
        )}
        <div className="flex min-w-0 flex-1 justify-center overflow-hidden">
          {warning ? <Badge tone="warning">{warning}</Badge> : <span role="status" className="truncate text-caption text-text-muted">{saving ? "Saving…" : updatingPreviews ? "Updating previews" : "Saved"}</span>}
        </div>
        <IconButton label="Keyboard shortcuts" onClick={openShortcuts}><Keyboard aria-hidden="true" /></IconButton>
        <IconButton label="Developer details" onClick={() => setDeveloper((open) => !open)}><Code2 aria-hidden="true" /></IconButton>
        <ThemeSwitch />
      </header>
      <div className="min-h-0 flex-1">
        <Panels id="cockpit-layout" label="Workspace" controller={panels} onLayoutChange={syncSidebars} onLayoutCommit={syncSidebars}>
          <Panel id="outline" defaultSize={20} minSize={12} collapsible collapsedSize="40px">
            <SidebarRail collapsed={sidebars.outline}>
              <IconButton label="Expand navigator" onClick={() => { panels.expand("outline"); syncSidebars(); }}><PanelLeftOpen aria-hidden="true" /></IconButton>
            </SidebarRail>
            <SidebarBody collapsed={sidebars.outline}>
            <nav id="architecture" tabIndex={-1} aria-label="Navigator" className="flex min-h-0 flex-1 flex-col">
            <PanelHeader actions={<><IconButton label="Refresh navigator" onClick={refresh}><RefreshCw aria-hidden="true" /></IconButton><IconButton label="Collapse navigator" onClick={() => { panels.collapse("outline"); syncSidebars(); }}><PanelLeftClose aria-hidden="true" /></IconButton></>}>
              Navigator
            </PanelHeader>
            <div className="border-b border-border p-2">
              {canvasView === "design-system" ? (
                <OutlineSearch model={model} selected={selected} designSystem={designSystem} onSelect={(id) => select(id)} />
              ) : (
                <OutlineSearch model={model} selected={nodeId} onSelect={(id) => select(id)} />
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-1">
              {canvasView === "design-system" ? (
                <DesignSystemTree view={designSystem} selected={selected} working={workingNodes} onSelect={(id) => select(id)} />
              ) : (
                <OutlineTree model={model} selected={nodeId} counts={counts} working={workingNodes} unavailable={unavailable} onSelect={(id) => select(id)} />
              )}
            </div>
            </nav>
            </SidebarBody>
          </Panel>
          <PanelHandle label="Resize outline" />
          <Panel id="canvas-panel" defaultSize={56} minSize={30}>
            <main id="canvas" tabIndex={-1} aria-label="Canvas" className="relative flex min-h-0 flex-1 flex-col">
            {canvasView === "site" ? (
            <SiteCanvas path={sitePath(model, nodeId)} revision={design?.revision ?? ""} selected={nodeId} definitionId={nodeId ? model.nodes[nodeId]?.definition?.id : undefined} />
            ) : canvasView === "app" ? (
            <Canvas
              project={name}
              model={model}
              previews={previews}
              variations={shownVariations.filter((item) => !item.nodeId.startsWith("ds:"))}
              editing={workingIds}
              actions={actions}
              selected={nodeId ? selected : null}
              expanded={expanded}
              collapsedVariations={collapsedVariations}
              onSelect={select}
              onToggle={toggle}
              onToggleVariations={toggleVariations}
              onOpen={(id) => {
                if (findVariation(id)?.status === "failed") return;
                select(id);
                setPreviewContext("isolated");
                setPreviewViewport(DEFAULT_VIEWPORT);
                setOpen(id);
              }}
              onNeedPreviews={request}
              onRetry={retry}
              onFix={chat?.available === false ? undefined : fixPreview}
            />
            ) : (
              <DesignSystemCanvas
                view={designSystem}
                selected={selected}
                previews={previews}
                editing={workingIds}
                onSelect={select}
                onNeedPreviews={request}
                onOpen={(id) => {
                  select(id);
                  setPreviewContext("isolated");
                  setPreviewViewport(DEFAULT_VIEWPORT);
                  setOpen(id);
                }}
                onRetry={retry}
              />
            )}
      <PreviewOverlay
        id={historyCapture ? "decision" : openTitle ? open : null}
        nodeId={openNodeId}
        title={historyCapture?.title ?? openTitle}
        model={model}
        context={previewContext}
        viewport={previewViewport}
        preview={historyCapture ? { nodeId: "decision", status: "ready", image: historyCapture.image, revision: "", viewport: DEFAULT_VIEWPORT } : open ? previews[previewKey(open, previewContext, previewViewport)] : undefined}
        hint={[opened?.state && opened.state !== "default" ? nodeStateLabel(opened.state) : undefined, open && variations.some((v) => v.nodeId === (opened?.nodeId ?? open)) ? "Use ← and → to move between variations" : undefined].filter(Boolean).join(" · ") || undefined}
        captureOnly={!!historyCapture}
        chooseDisabled={opened?.status !== "candidate"}
        onContext={(next) => {
          setPreviewContext(next);
        }}
        onViewport={(next) => {
          setPreviewViewport(next);
        }}
        onClose={() => {
          const restore = open;
          setOpen(null);
          setHistoryCapture(null);
          setPreviewContext("isolated");
          setPreviewViewport(DEFAULT_VIEWPORT);
          void api.stopLivePreview().catch(() => {});
          focusCard(restore ?? selected);
        }}
        onChoose={opened && !historyCapture ? () => {
          setOpen(null);
          setHistoryCapture(null);
          setPreviewContext("isolated");
          setPreviewViewport(DEFAULT_VIEWPORT);
          void api.stopLivePreview().catch(() => {});
          void actions.choose(opened.id);
        } : undefined}
        onOpenSource={!historyCapture && open && model.nodes[openNodeId ?? ""]?.definition ? () => void act("open-source", { id: selected }) : undefined}
        sourcePath={model.nodes[openNodeId ?? ""]?.definition?.source.file}
        onRetry={(id) => retry(id, previewContext, previewViewport)}
        onFix={chat?.available === false ? undefined : fixPreview}
      />
            </main>
          </Panel>
          <PanelHandle label="Resize chat" />
          <Panel id="chat-panel" defaultSize={24} minSize={16} collapsible collapsedSize="40px">
            <SidebarRail collapsed={sidebars.chat}>
              <IconButton label="Expand chat" onClick={() => { panels.expand("chat-panel"); syncSidebars(); }}><PanelRightOpen aria-hidden="true" /></IconButton>
            </SidebarRail>
            <SidebarBody collapsed={sidebars.chat}>
            <aside id="chat" tabIndex={-1} aria-label="Chat" className="flex min-h-0 flex-1 flex-col">
            <PanelHeader leading={<IconButton label="Collapse chat" onClick={() => { panels.collapse("chat-panel"); syncSidebars(); }}><PanelRightClose aria-hidden="true" /></IconButton>}>Chat</PanelHeader>
            <ChatPanel
              chat={chat}
              scope={scopeParts}
              brief={variation?.brief}
              outOfScope={chat?.running ? undefined : variation?.outOfScope}
              designSystem={variation?.designSystem}
              source={node?.definition ? `${node.definition.source.file}:${node.definition.source.line}` : undefined}
              usages={usageParts}
              uncertain={node?.uncertain}
              decisions={nodeDecisions}
              history={revisionHistory}
              onScope={select}
              onCapture={(title, image) => {
                setOpen(null);
                setHistoryCapture({ title, image });
              }}
              onPreviewRevision={async (revision, summary) => {
                try {
                  const res = await api.design<{ title: string; image: string }>("preview-revision", { id: selected, revision });
                  if (!res.result?.image) throw new Error("This revision could not be previewed.");
                  setOpen(null);
                  setHistoryCapture({ title: res.result.title || summary, image: res.result.image });
                } catch (e) {
                  notify((e as Error).message, { error: true });
                }
              }}
              onRestoreRevision={async (revision) => {
                const result = await act<{ summary: string }>("restore-revision", { id: selected, revision });
                if (result) notify(`Restored ${result.summary}`, { action: { label: "Undo", run: () => act("undo", { target: variation?.id }) } });
              }}
              onRestoreVariation={async (id) => {
                await act("restore", { id });
                notify("Restored the variation.");
              }}
              onPreviewVariation={async (id, title) => {
                try {
                  const res = await api.design<{ title: string; image: string }>("preview-variation", { id });
                  if (!res.result?.image) throw new Error("This variation could not be previewed.");
                  setOpen(null);
                  setHistoryCapture({ title: res.result.title || title, image: res.result.image });
                } catch (e) {
                  notify((e as Error).message, { error: true });
                }
              }}
              onDiscardVariation={async (id) => {
                await actions.discard(id);
              }}
              onConfirm={node?.uncertain ? async () => {
                await act("confirm-node", { id: node.id });
              } : undefined}
              onHide={node?.uncertain ? async () => {
                if (await act("hide-node", { id: node.id }) !== undefined) setSelected(node.parentId);
              } : undefined}
              exploreEnabled={canvasView === "app"}
              showExploreControls={canvasView === "app"}
              onSend={async (message, kind, count, constraints, state) => {
                const next = await api.chat({ message, scope: canvasView === "design-system" ? (selected ?? "ds:") : canvasView === "site" ? nodeId : selected, kind, count, constraints, state });
                receive(next);
                if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
              }}
              onStop={async () => {
                const next = await api.stopChat();
                receive(next);
                if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
              }}
              onContinue={async () => {
                const next = await api.continueChat();
                receive(next);
                if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
              }}
              onUnqueue={async (id) => {
                const next = await api.unqueueChat(id);
                receive(next);
                if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
              }}
              onChoice={async (id) => {
                select(id);
                const next = await api.chat({ message: `Use ${id}.`, scope: id });
                receive(next);
                if (next.chat) setChat((prev) => newerChat(prev, next.chat!));
              }}
            />
            </aside>
            </SidebarBody>
          </Panel>
        </Panels>
      </div>
      {developer && (
        <DeveloperPanel
          details={details}
          error={detailsError}
          onRestore={async (revision) => {
            const result = await act<{ summary: string }>("restore-revision", { id: selected, revision });
            if (result) notify(`Restored ${result.summary}`, { action: { label: "Undo", run: () => act("undo", { target: variation?.id }) } });
          }}
          onClose={() => setDeveloper(false)}
        />
      )}
      <ApplyDialog prompt={prompt?.result ?? null} onClose={() => setPrompt(null)} onApply={apply} onFix={chat?.available === false ? undefined : fixCommit} />
      <ShortcutSheet open={shortcuts} onClose={closeShortcuts} />
      <Toasts />
    </div>
  );
}

function Centered({ children }: { children: string }) {
  return <div className="flex h-full items-center justify-center text-text-muted">{children}</div>;
}

function sameArchitecture(left: ArchitectureModel, right: ArchitectureModel) {
  return left.rootId === right.rootId && JSON.stringify(left.nodes) === JSON.stringify(right.nodes) && JSON.stringify(left.warnings) === JSON.stringify(right.warnings);
}
