import clsx from "clsx";
import { useEffect, useRef, type CSSProperties } from "react";
import { previewKey } from "../../../core/previews/context";
import type { PreviewState } from "../../../core/previews/types";
import type { DesignSystemContainer, DesignSystemIcon, DesignSystemTokenValue, DesignSystemView } from "../../../core/design-system-types";
import { DEFAULT_VIEWPORT } from "../../../core/previews/viewport";
import { api } from "../../app/api";
import { Badge, Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../design-system";
import { PreviewImage } from "../PreviewImage";

interface Props {
  view: DesignSystemView;
  selected: string | null;
  previews: Record<string, PreviewState>;
  editing: string[];
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onNeedPreviews: (ids: string[]) => void;
  onRetry: (id: string) => Promise<void>;
}

export function DesignSystemCanvas({ view, selected, previews, editing, onSelect, onOpen, onNeedPreviews, onRetry }: Props) {
  const libraryIds = collectLibraryIds(view.roots);
  const working = new Set(editing);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (libraryIds.length) onNeedPreviews(libraryIds);
  }, [libraryIds.join(), onNeedPreviews, previews]);
  useEffect(() => {
    if (!selected || selected === "ds:") return;
    const root = scroller.current;
    const target = root?.querySelector<HTMLElement>(`[data-container="${CSS.escape(selected)}"]`);
    if (!root || !target) return;
    const viewBox = root.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const inset = 5;
    if (box.top >= viewBox.top + inset && box.bottom <= viewBox.bottom) return;
    const top = Math.max(0, root.scrollTop + box.top - viewBox.top - inset);
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (typeof root.scrollTo === "function") root.scrollTo({ top, behavior });
    else root.scrollTop = top;
  }, [selected]);
  return (
    <div ref={scroller} className="h-full overflow-auto bg-canvas p-4" onClick={() => onSelect("ds:")}>
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        {view.setup === "pending" && <p className="text-caption text-text-muted">Discovering the design system…</p>}
        {view.roots.map((root) => (
          <ContainerCard key={root.id} container={root} selected={selected} previews={previews} working={working} onSelect={onSelect} onOpen={onOpen} onRetry={onRetry} />
        ))}
      </div>
    </div>
  );
}

function ContainerCard({
  container,
  selected,
  previews,
  working,
  onSelect,
  onOpen,
  onRetry,
}: {
  container: DesignSystemContainer;
  selected: string | null;
  previews: Record<string, PreviewState>;
  working: Set<string>;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onRetry: (id: string) => Promise<void>;
}) {
  const active = selected === container.id;
  const component = container.kind === "component";
  const building = working.has(container.id) || (working.has("ds:") && (container.kind === "foundations" || container.kind === "library"));
  const preview = component ? previews[previewKey(container.id, "isolated", DEFAULT_VIEWPORT)] : undefined;
  return (
    <section
      data-container={container.id}
      tabIndex={component ? -1 : undefined}
      className={clsx(
        "relative overflow-hidden rounded-card border bg-surface p-3",
        component && "group/card",
        active ? "border-accent outline outline-2 outline-accent" : "border-border",
        building && "building-card",
        building && container.empty && "building-sketch",
      )}
      aria-label={container.label}
      aria-busy={building || undefined}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(container.id);
      }}
      onDoubleClick={component ? (event) => {
        event.stopPropagation();
        onOpen(container.id);
      } : undefined}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          className="text-left text-title font-semibold text-text"
          aria-pressed={active}
          onClick={(event) => {
            event.stopPropagation();
            onSelect(container.id);
          }}
        >
          {container.label}
        </button>
        {building ? <Badge tone="accent">Building</Badge> : null}
        {container.unused ? <Badge>Unused</Badge> : null}
      </div>
      {container.empty && !container.children.length && container.kind !== "component" && (
        <p className="text-caption text-text-muted">Nothing here yet. Select this container and ask the agent to create it.</p>
      )}
      {!!container.tokens.length && <TokenTable container={container} />}
      {container.kind === "icon-set" && !!container.icons.length && <IconGallery icons={container.icons} />}
      {component && (
        <div className="relative h-40 overflow-hidden rounded-card border border-border bg-canvas">
          <PreviewImage
            id={container.id}
            name={container.label}
            preview={preview}
            fit="scale"
            onRetry={onRetry}
          />
          <Button
            variant="secondary"
            size="pill"
            className={clsx("absolute top-1.5 right-1.5 z-10", active ? "opacity-100" : "opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100")}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(container.id);
            }}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            Enlarge <span className="sr-only">{container.label}</span>
          </Button>
        </div>
      )}
      {!!container.children.length && (
        <div className="mt-3 flex flex-col gap-3">
          {container.children.map((child) => (
            <ContainerCard key={child.id} container={child} selected={selected} previews={previews} working={working} onSelect={onSelect} onOpen={onOpen} onRetry={onRetry} />
          ))}
        </div>
      )}
      {building && <div aria-hidden="true" className="building-shimmer pointer-events-none absolute inset-0" />}
    </section>
  );
}

function TokenTable({ container }: { container: DesignSystemContainer }) {
  const type = container.path.includes("typography") || container.tokens.some((token) => token.category === "typography");
  return (
    <Table label={`${container.label} tokens`}>
      <TableHeader>
        <TableRow>
          <TableHead>Token</TableHead>
          <TableHead>Value</TableHead>
          {!type && <TableHead>Specimen</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {container.tokens.map((token) => type ? (
          <TableRow key={token.name}>
            <TableCell colSpan={2}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="whitespace-nowrap font-mono text-caption">{token.name}</span>
                <span className="whitespace-nowrap font-mono text-caption">{token.status === "unavailable" ? "Unavailable" : token.value}</span>
              </div>
              <div className="mt-1 overflow-x-auto">
                <Specimen token={token} kind={container.path} />
              </div>
            </TableCell>
          </TableRow>
        ) : (
          <TableRow key={token.name}>
            <TableCell className="whitespace-nowrap font-mono text-caption">{token.name}</TableCell>
            <TableCell className="whitespace-nowrap font-mono text-caption">{token.status === "unavailable" ? "Unavailable" : token.value}</TableCell>
            <TableCell>
              <Specimen token={token} kind={container.path} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function IconGallery({ icons }: { icons: DesignSystemIcon[] }) {
  const sizes = [...new Set(icons.map((icon) => icon.size).filter((size): size is string => !!size))];
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-3">
        {icons.map((icon) => (
          <li key={icon.file} className="flex w-20 flex-col items-center gap-1">
            <span className="flex size-12 items-center justify-center rounded-control border border-border bg-canvas">
              <HostIcon file={icon.file} name={icon.name} className="size-8" />
            </span>
            <span className="w-full truncate text-center text-caption text-text-muted" title={icon.name}>{icon.name}</span>
          </li>
        ))}
      </ul>
      {sizes.length > 1 && (
        <Table label="Icon sizes">
          <TableHeader>
            <TableRow>
              <TableHead>Size</TableHead>
              <TableHead>Icons</TableHead>
              <TableHead>Specimen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sizes.map((size) => {
              const group = icons.filter((icon) => icon.size === size);
              const sample = group[0]!;
              return (
                <TableRow key={size}>
                  <TableCell className="font-mono text-caption">{size}</TableCell>
                  <TableCell className="text-caption">{group.map((icon) => icon.name).join(", ")}</TableCell>
                  <TableCell>
                    <HostIcon file={sample.file} className="size-8" />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function Specimen({ token, kind }: { token: DesignSystemTokenValue; kind: string }) {
  if (token.status === "unavailable") return <span className="text-caption text-text-muted">Unavailable</span>;
  if (token.category === "color" || kind.endsWith("color")) {
    return <span className="inline-block size-6 rounded-control border border-border" style={{ background: token.value }} title={token.value} />;
  }
  if (token.category === "typography" || kind.endsWith("typography") || /typography|type|font/.test(kind)) {
    return <span className={clsx("inline-block", /line-height|leading/.test(token.name) ? "whitespace-pre-line" : "whitespace-nowrap")} style={typographySpecimenStyle(token)}>{typographySpecimenText(token)}</span>;
  }
  if (token.category === "spacing" || kind.endsWith("spacing")) {
    return <span className="inline-block h-2 rounded-control bg-text-muted" style={{ width: token.value }} />;
  }
  if (token.category === "corners" || kind.endsWith("corners")) {
    return <span className="inline-block size-8 border border-border bg-surface-hover" style={{ borderRadius: token.value }} />;
  }
  if (token.category === "motion" || kind.endsWith("motion")) {
    return <span className="text-caption text-text-muted">{token.value}</span>;
  }
  if (token.category === "iconography" || kind.includes("iconography")) {
    return <span className="text-caption text-text-muted">{token.value}</span>;
  }
  return <span className="text-caption text-text-muted">{token.value}</span>;
}

function typographySpecimenStyle(token: DesignSystemTokenValue): CSSProperties {
  const name = token.name.toLowerCase();
  const value = token.value.trim();
  if (/family|typeface/.test(name) || ((value.includes(",") || /serif|sans|mono/.test(value)) && !/^\d/.test(value))) {
    return { fontFamily: value, fontSize: "1rem", lineHeight: 1.2 };
  }
  if (/weight/.test(name)) return { fontWeight: value, fontSize: "1rem", lineHeight: 1.2 };
  if (/line-height|leading/.test(name)) return { fontSize: "1rem", lineHeight: value };
  if (/letter-spacing|tracking/.test(name)) return { fontSize: "1rem", lineHeight: 1.2, letterSpacing: value };
  if (/font-size|text-size|(^|--)text-/.test(name) || /^\d+(\.\d+)?(px|rem|em|%)$/.test(value)) {
    return { fontSize: value, lineHeight: 1 };
  }
  return { fontSize: "1rem", lineHeight: 1.2 };
}

function typographySpecimenText(token: DesignSystemTokenValue) {
  return /line-height|leading/.test(token.name.toLowerCase()) ? "Sample\nSample" : "Sample";
}

function HostIcon({ file, name, className }: { file: string; name?: string; className?: string }) {
  const url = `url("${api.icon(file)}")`;
  return (
    <span
      role={name ? "img" : undefined}
      aria-label={name}
      className={clsx("inline-block bg-text", className)}
      style={{
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
        WebkitMaskSize: "contain",
        maskSize: "contain",
      }}
    />
  );
}

function collectLibraryIds(nodes: DesignSystemContainer[]): string[] {
  return nodes.flatMap((node) => [...(node.kind === "component" ? [node.id] : []), ...collectLibraryIds(node.children)]);
}
