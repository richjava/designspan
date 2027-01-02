import fs from "node:fs";
import path from "node:path";
import { cockpitDir } from "./config";
import { insidePath } from "./platform";
import { summariseDesignSystem } from "./design-system";
import type { ArchitectureModel, ArchitectureNode } from "./architecture/types";
import { componentKey, usedComponents } from "./used-components";
import {
  FOUNDATION_DEFAULTS,
  ICONOGRAPHY_CHILDREN,
  defaultFoundationConfig,
  designSystemId,
  flattenContainers,
  type DesignSystemConfig,
  type DesignSystemContainer,
  type DesignSystemContainerConfig,
  type DesignSystemIcon,
  type DesignSystemSetup,
  type DesignSystemTokenValue,
  type DesignSystemView,
  type TokenCategory,
} from "./design-system-types";

export {
  DS_PREFIX,
  FOUNDATION_DEFAULTS,
  containerTrail,
  designSystemId,
  designSystemPath,
  designSystemScopeName,
  fallbackDesignSystemView,
  findContainer,
  flattenContainers,
  isDesignSystemId,
  libraryExploreAllowed,
} from "./design-system-types";
export type {
  DesignSystemConfig,
  DesignSystemContainer,
  DesignSystemContainerConfig,
  DesignSystemIcon,
  DesignSystemKind,
  DesignSystemSetup,
  DesignSystemTokenValue,
  DesignSystemView,
  TokenCategory,
} from "./design-system-types";

export const DESIGN_SYSTEM_FILE = "design-system.json";

const FOUNDATION_CATEGORY: Record<string, TokenCategory> = {
  ...Object.fromEntries(FOUNDATION_DEFAULTS.map((item) => [item.id, item.category])),
  "foundations/iconography/tokens": "iconography",
};

export const DESIGN_SYSTEM_SETUP_MESSAGE =
  "Populate every node of the host design system. Write `.cockpit/design-system.json` with Foundations and the Component library. Keep the default Foundations containers: Colour, Typography, Grid and layout, Spacing, Corners, Iconography and Motion. Iconography has Tokens and Icons. Add nested containers when the system is richer. Name source files and token names on every Foundations container that has them. List icon files on Iconography › Icons. Populate the Component library with every component the app uses, one entry per definition, including used primitives that stay off the App tree, and keep unused library components. Write a specimen or preview harness for every library component. Do not leave the Component library empty or limited to unused primitives. Do not change product UI. Set setup to ready when every node is populated.";

export const DESIGN_SYSTEM_REFRESH_MESSAGE =
  "Design-system files changed. Inspect the host design system again and update `.cockpit/design-system.json` so every node stays populated. Keep the default Foundations containers, with source files and token names. Keep Iconography › Tokens and Iconography › Icons. Keep the Component library aligned with components the app uses, and write any missing specimens. Do not add unused library components that are not already in the configuration. Do not change product UI.";

export function designSystemConfigPath(dir: string) {
  return path.join(cockpitDir(dir), DESIGN_SYSTEM_FILE);
}

export function defaultDesignSystemConfig(setup: DesignSystemSetup = "skeleton"): DesignSystemConfig {
  return {
    version: 1,
    setup,
    roots: [
      {
        id: "foundations",
        label: "Foundations",
        kind: "foundations",
        children: defaultFoundationConfig(),
      },
      { id: "library", label: "Component library", kind: "library", children: [] },
    ],
  };
}

export function mergeDefaultContainers(config: DesignSystemConfig): DesignSystemConfig {
  const roots: DesignSystemContainerConfig[] = config.roots.map((root) => ({ ...root, children: root.children ? [...root.children] : [] }));
  let foundations = roots.find((root) => root.id === "foundations" || root.kind === "foundations");
  if (!foundations) {
    foundations = { ...defaultDesignSystemConfig(config.setup).roots[0]!, children: [...(defaultDesignSystemConfig(config.setup).roots[0]!.children ?? [])] };
    roots.unshift(foundations);
  }
  foundations.children = foundations.children ?? [];
  for (const item of defaultFoundationConfig()) {
    if (!findConfig(foundations.children, item.id)) foundations.children.push(item);
  }
  const iconography = findConfig(foundations.children, "foundations/iconography");
  if (iconography) ensureIconographyChildren(iconography);
  if (!roots.find((root) => root.id === "library" || root.kind === "library")) {
    roots.push({ id: "library", label: "Component library", kind: "library", children: [] });
  }
  return { version: 1, setup: config.setup ?? "ready", roots };
}

export function readDesignSystemConfig(dir: string): DesignSystemConfig | null {
  const file = designSystemConfigPath(dir);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<DesignSystemConfig>;
    if (!parsed || !Array.isArray(parsed.roots)) return mergeDefaultContainers(defaultDesignSystemConfig("skeleton"));
    return mergeDefaultContainers({ version: 1, setup: parsed.setup ?? "ready", roots: parsed.roots });
  } catch {
    return mergeDefaultContainers(defaultDesignSystemConfig("skeleton"));
  }
}

export function writeDesignSystemConfig(dir: string, config: DesignSystemConfig) {
  fs.mkdirSync(cockpitDir(dir), { recursive: true });
  fs.writeFileSync(designSystemConfigPath(dir), JSON.stringify(mergeDefaultContainers(config), null, 2) + "\n");
}

export function discoverLibraryComponents(dir: string): DesignSystemContainerConfig[] {
  const summary = summariseDesignSystem(dir);
  const files = summary.components.filter((file) => /\.(tsx|jsx|ts|js)$/.test(file));
  const out: DesignSystemContainerConfig[] = [];
  for (const file of files) {
    for (const exportName of exportedComponents(dir, file)) {
      const slug = slugify(exportName === "default" ? path.basename(file).replace(/\.[^.]+$/, "") : exportName);
      if (out.some((item) => item.id === `library/${slug}`)) continue;
      out.push({
        id: `library/${slug}`,
        label: exportName === "default" ? titleCase(slug) : exportName,
        kind: "component",
        source: file,
        exportName,
        files: [file],
        specimen: `.cockpit/previews/${file.replace(/\W+/g, "-")}-${exportName}.tsx`,
      });
    }
  }
  return out;
}

export function writeDesignSystemSkeleton(dir: string, model?: ArchitectureModel) {
  writeDesignSystemConfig(dir, populateDesignSystemConfig(dir, defaultDesignSystemConfig("skeleton"), model));
  return readDesignSystemConfig(dir)!;
}

export function ensureDesignSystemConfig(dir: string, options: { agentAvailable: boolean; model?: ArchitectureModel }) {
  const existing = readDesignSystemConfig(dir);
  if (existing) {
    const populated = populateDesignSystemConfig(dir, existing, options.model);
    if (JSON.stringify(populated) !== JSON.stringify(existing)) writeDesignSystemConfig(dir, populated);
    return readDesignSystemConfig(dir)!;
  }
  if (!options.agentAvailable) return writeDesignSystemSkeleton(dir, options.model);
  writeDesignSystemConfig(dir, populateDesignSystemConfig(dir, defaultDesignSystemConfig("pending"), options.model));
  return readDesignSystemConfig(dir)!;
}

export function populateDesignSystemConfig(dir: string, config: DesignSystemConfig, model?: ArchitectureModel): DesignSystemConfig {
  const tokens = parseDesignTokens(dir);
  const icons = discoverIcons(dir);
  const used = usedComponents(dir, model);
  const merged = mergeDefaultContainers(config);
  const library = mergeLibraryComponents(dir, merged, used);
  for (const root of merged.roots) fillFoundationTokens(root, tokens, icons);
  const libraryRoot = merged.roots.find((root) => root.id === "library" || root.kind === "library");
  if (libraryRoot) libraryRoot.children = mergeLibraryChildren(libraryRoot.children ?? [], library);
  return merged;
}

function fillFoundationTokens(node: DesignSystemContainerConfig, tokens: DesignSystemTokenValue[], icons: DesignSystemIcon[]) {
  for (const child of node.children ?? []) fillFoundationTokens(child, tokens, icons);
  const category = FOUNDATION_CATEGORY[node.id];
  if (node.kind === "icon-set" || node.id === "foundations/iconography/icons") {
    if (!(node.files ?? []).length && icons.length) node.files = icons.map((icon) => icon.file);
    return;
  }
  if (!category) return;
  if (!(node.tokens ?? []).length) {
    const matched = tokens.filter((token) => token.category === category && token.name.startsWith("--")).map((token) => token.name);
    if (matched.length) node.tokens = matched;
  }
  if (!(node.files ?? []).length) {
    const files = [...new Set(tokens.filter((token) => (node.tokens ?? []).includes(token.name)).map((token) => token.file).filter(Boolean))];
    if (files.length) node.files = files;
  }
}

export function parseDesignTokens(dir: string): DesignSystemTokenValue[] {
  const summary = summariseDesignSystem(dir);
  const files = [...new Set([...summary.tokens, ...summary.styles])];
  const tokens: DesignSystemTokenValue[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    let text = "";
    try {
      text = fs.readFileSync(path.join(dir, file), "utf8");
    } catch {
      continue;
    }
    for (const match of text.matchAll(/--([A-Za-z0-9_-]+)\s*:\s*([^;]+);/g)) {
      const name = `--${match[1]}`;
      if (seen.has(name)) continue;
      seen.add(name);
      const value = match[2]!.trim();
      tokens.push({ name, value, category: categoriseToken(name, value), file, status: value ? "ready" : "unavailable" });
    }
  }
  return tokens;
}

export function discoverIcons(dir: string): DesignSystemIcon[] {
  return iconFiles(dir).map((file) => {
    const size = readIconSize(path.join(dir, file));
    return { name: path.basename(file), file, ...size };
  });
}

export function iconFilePath(dir: string, file: string, icons = discoverIcons(dir)) {
  const rel = file.replaceAll("\\", "/");
  if (!icons.some((icon) => icon.file === rel)) return null;
  const full = path.resolve(dir, rel);
  if (!insidePath(dir, full)) return null;
  return fs.existsSync(full) ? full : null;
}

export function loadDesignSystemView(dir: string, model?: ArchitectureModel): DesignSystemView {
  const config = readDesignSystemConfig(dir) ?? defaultDesignSystemConfig("missing");
  const tokens = parseDesignTokens(dir);
  const icons = discoverIcons(dir);
  const used = usedComponents(dir, model);
  const library = mergeLibraryComponents(dir, config, used);
  const merged = mergeDefaultContainers(config);
  const libraryRoot = merged.roots.find((root) => root.id === "library" || root.kind === "library");
  if (libraryRoot) libraryRoot.children = mergeLibraryChildren(libraryRoot.children ?? [], library);
  const usedKeys = new Set(used.map((item) => componentKey(item.source, item.exportName)));
  const roots = merged.roots.map((root) => toContainer(root, tokens, library, usedKeys, icons));
  return { setup: config.setup === "missing" ? "missing" : merged.setup, roots, tokens, fileStamp: sourceStamp(dir) };
}

export function summariseDesignSystemConfig(view: DesignSystemView) {
  const summarise = (node: DesignSystemContainer): unknown => ({
    id: node.id,
    label: node.label,
    kind: node.kind,
    files: node.files,
    tokens: node.tokens.map((token) => token.name),
    source: node.source,
    exportName: node.exportName,
    specimen: node.specimen,
    empty: node.empty,
    unused: node.unused,
    children: node.children.map(summarise),
  });
  return { setup: view.setup, file: `.cockpit/${DESIGN_SYSTEM_FILE}`, roots: view.roots.map(summarise) };
}

export function libraryArchitectureNodes(view: DesignSystemView, rootId: string): Record<string, ArchitectureNode> {
  const nodes: Record<string, ArchitectureNode> = {};
  for (const container of flattenContainers(view)) {
    if (container.kind !== "component" || !container.source || !container.exportName) continue;
    nodes[container.id] = {
      id: container.id,
      type: "component",
      name: container.label,
      parentId: rootId,
      children: [],
      definition: {
        id: `${container.source}#${container.exportName}`,
        exportName: container.exportName,
        source: { file: container.source, line: 1 },
        needsProps: true,
      },
    };
  }
  return nodes;
}

export function withLibraryNodes(model: ArchitectureModel, view: DesignSystemView): ArchitectureModel {
  return { ...model, nodes: { ...model.nodes, ...libraryArchitectureNodes(view, model.rootId) } };
}

export function sourceStamp(dir: string) {
  const summary = summariseDesignSystem(dir);
  return [...summary.tokens, ...summary.styles, ...summary.components, ...summary.config, ...summary.directories].join("|");
}

export function needsDesignSystemDiscovery(dir: string) {
  const config = readDesignSystemConfig(dir);
  return !config || config.setup === "skeleton" || config.setup === "pending" || config.setup === "missing";
}

function mergeLibraryComponents(dir: string, config: DesignSystemConfig, used: ReturnType<typeof usedComponents>) {
  const discovered = discoverLibraryComponents(dir);
  const listed = flattenConfig(config.roots).filter((item) => item.kind === "component");
  const byKey = new Map<string, DesignSystemContainerConfig>();
  const add = (item: DesignSystemContainerConfig) => {
    if (!item.source || !item.exportName) return;
    const key = componentKey(item.source, item.exportName);
    if (!byKey.has(key)) byKey.set(key, item);
  };
  for (const item of used) {
    add({
      id: `library/${slugify(item.exportName === "default" ? item.name : item.exportName)}`,
      label: item.name,
      kind: "component",
      source: item.source,
      exportName: item.exportName,
      files: [item.source],
      specimen: `.cockpit/previews/${item.source.replace(/\W+/g, "-")}-${item.exportName}.tsx`,
    });
  }
  for (const item of listed) {
    if (!item.source || !item.exportName) continue;
    const key = componentKey(item.source, item.exportName);
    const existing = byKey.get(key);
    byKey.set(key, existing ? { ...existing, ...item, files: item.files ?? existing.files, specimen: item.specimen ?? existing.specimen } : item);
  }
  if (config.setup !== "ready") {
    for (const item of discovered) add(item);
  }
  const usedKeys = new Set(used.map((item) => componentKey(item.source, item.exportName)));
  const seenIds = new Set<string>();
  return [...byKey.values()]
    .map((item) => {
      let id = item.id;
      if (seenIds.has(id)) id = `library/${slugify(`${item.source ?? item.label}-${item.exportName ?? item.label}`)}`;
      seenIds.add(id);
      return id === item.id ? item : { ...item, id };
    })
    .sort((a, b) => Number(usedKeys.has(componentKey(b.source!, b.exportName!))) - Number(usedKeys.has(componentKey(a.source!, a.exportName!))) || a.label.localeCompare(b.label));
}

function mergeLibraryChildren(existing: DesignSystemContainerConfig[], library: DesignSystemContainerConfig[]) {
  const groups = existing.filter((item) => item.kind !== "component");
  const listed = flattenConfig(existing).filter((item) => item.kind === "component");
  const seen = new Set(listed.flatMap((item) => (item.source && item.exportName ? [componentKey(item.source, item.exportName)] : [])));
  const extra = library.filter((item) => item.source && item.exportName && !seen.has(componentKey(item.source, item.exportName)));
  if (!groups.length) return library.map((item) => listed.find((entry) => entry.source === item.source && entry.exportName === item.exportName) ?? item);
  return [...existing, ...extra];
}

function flattenConfig(nodes: DesignSystemContainerConfig[]): DesignSystemContainerConfig[] {
  return nodes.flatMap((node) => [node, ...flattenConfig(node.children ?? [])]);
}

function toContainer(config: DesignSystemContainerConfig, tokens: DesignSystemTokenValue[], library: DesignSystemContainerConfig[], usedKeys = new Set<string>(), icons: DesignSystemIcon[] = []): DesignSystemContainer {
  const children = (config.children ?? []).map((child) => toContainer(child, tokens, library, usedKeys, icons));
  if (config.kind === "library" && !children.length) {
    children.push(...library.map((child) => toContainer(child, tokens, library, usedKeys, icons)));
  }
  const named = (config.tokens ?? []).flatMap((name) => {
    const token = tokens.find((item) => item.name === name || item.name === `--${name.replace(/^--/, "")}`);
    return token ? [token] : [{ name: name.startsWith("--") ? name : `--${name}`, value: "", category: FOUNDATION_CATEGORY[config.id] ?? "color", file: config.files?.[0] ?? "", status: "unavailable" as const }];
  });
  const category = FOUNDATION_CATEGORY[config.id];
  const inferred = !named.length && category && config.kind === "token-set" ? tokens.filter((token) => token.category === category) : [];
  const ownTokens = named.length ? named : inferred;
  const ownIcons = config.kind === "icon-set" ? iconsFor(config, icons) : [];
  const files = [...new Set([...(config.files ?? []), ...ownTokens.map((token) => token.file).filter(Boolean), ...ownIcons.map((icon) => icon.file), ...(config.source ? [config.source] : [])])];
  const empty = !children.length && !ownTokens.length && !ownIcons.length && config.kind !== "component";
  return {
    id: designSystemId(config.id),
    path: config.id,
    label: config.label,
    kind: config.kind,
    files,
    tokens: ownTokens,
    icons: ownIcons,
    children,
    source: config.source,
    exportName: config.exportName,
    specimen: config.specimen,
    empty: config.kind === "component" ? !config.source : empty,
    unused: config.kind === "component" && !!config.source && !!config.exportName ? !usedKeys.has(componentKey(config.source, config.exportName)) : undefined,
  };
}

function ensureIconographyChildren(node: DesignSystemContainerConfig) {
  const previousTokens = (node.tokens ?? []).filter((name) => name.startsWith("--"));
  const previousFiles = node.files ?? [];
  node.kind = "group";
  node.children = node.children ?? [];
  for (const item of ICONOGRAPHY_CHILDREN) {
    if (!findConfig(node.children, item.id)) {
      node.children.push({
        id: item.id,
        label: item.label,
        kind: item.kind,
        ...(item.kind === "token-set" ? { tokens: previousTokens, files: previousFiles.filter((file) => !/\.(svg|png|jpe?g|webp|tsx)$/i.test(file)) } : { files: previousFiles.filter((file) => /\.(svg|png|jpe?g|webp)$/i.test(file)) }),
      });
    }
  }
  node.tokens = undefined;
}

function iconsFor(config: DesignSystemContainerConfig, icons: DesignSystemIcon[]) {
  const listed = new Set(config.files ?? []);
  return listed.size ? icons.filter((icon) => listed.has(icon.file)) : icons;
}

function findConfig(nodes: DesignSystemContainerConfig[], id: string): DesignSystemContainerConfig | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const child = node.children && findConfig(node.children, id);
    if (child) return child;
  }
  return undefined;
}

function categoriseToken(name: string, value: string): TokenCategory {
  const key = `${name} ${value}`.toLowerCase();
  if (/(^|--)(color|bg|background|fg|foreground|accent|border|fill|stroke|muted|card|text)/.test(name) || /#|rgb|hsl|oklch|lab\(|color-mix/.test(value)) return "color";
  if (/font|type|leading|tracking|letter|text-/.test(key)) return "typography";
  if (/radius|rounded|corner/.test(key)) return "corners";
  if (/duration|ease|motion|transition|delay|animate/.test(key)) return "motion";
  if (/grid|breakpoint|column|container|max-w|screen|layout/.test(key)) return "grid";
  if (/icon/.test(key)) return "iconography";
  if (/space|gap|padding|margin|inset|size/.test(key)) return "spacing";
  if (/^\d+(\.\d+)?(px|rem|em|%)$/.test(value.trim())) return "spacing";
  return "color";
}

function exportedComponents(dir: string, file: string) {
  let text = "";
  try {
    text = fs.readFileSync(path.join(dir, file), "utf8");
  } catch {
    return [];
  }
  const names = new Set<string>();
  for (const match of text.matchAll(/export\s+(?:async\s+)?function\s+([A-Z][A-Za-z0-9]*)/g)) names.add(match[1]!);
  for (const match of text.matchAll(/export\s+(?:const|let)\s+([A-Z][A-Za-z0-9]*)/g)) names.add(match[1]!);
  for (const match of text.matchAll(/export\s+\{\s*([^}]+)\s*\}/g)) {
    for (const part of match[1]!.split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[A-Z]/.test(name)) names.add(name);
    }
  }
  if (/export\s+default\s+/.test(text) && !names.size) names.add("default");
  return [...names];
}

function iconFiles(dir: string) {
  const roots = ["icons", "src/icons", "assets/icons", "public/icons", "components/icons", "src/components/icons"];
  const out: string[] = [];
  for (const root of roots) {
    const full = path.join(dir, root);
    if (!fs.existsSync(full)) continue;
    walkFiles(full, dir, out);
  }
  return out.filter((file) => /\.(svg|png|jpe?g|webp)$/i.test(file)).slice(0, 80);
}

function readIconSize(file: string): Pick<DesignSystemIcon, "width" | "height" | "size"> {
  try {
    if (/\.svg$/i.test(file)) {
      const text = fs.readFileSync(file, "utf8");
      const width = svgLength(text, "width");
      const height = svgLength(text, "height");
      const viewBox = text.match(/viewBox\s*=\s*["']\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*["']/i);
      const w = width ?? (viewBox ? Number(viewBox[3]) : undefined);
      const h = height ?? (viewBox ? Number(viewBox[4]) : undefined);
      return sizeOf(w, h);
    }
    if (/\.png$/i.test(file)) {
      const buf = fs.readFileSync(file);
      if (buf.length >= 24 && buf.toString("ascii", 1, 4) === "PNG") return sizeOf(buf.readUInt32BE(16), buf.readUInt32BE(20));
    }
  } catch {
    return {};
  }
  return {};
}

function svgLength(text: string, attr: string) {
  const match = text.match(new RegExp(`${attr}\\s*=\\s*["']\\s*([\\d.]+)`, "i"));
  return match ? Number(match[1]) : undefined;
}

function sizeOf(width?: number, height?: number): Pick<DesignSystemIcon, "width" | "height" | "size"> {
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return {};
  return { width, height, size: width === height ? `${width}` : `${width}×${height}` };
}

function walkFiles(dir: string, root: string, out: string[]) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, root, out);
    else out.push(path.relative(root, full).split(path.sep).join("/"));
  }
}

function slugify(value: string) {
  return value.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "component";
}

function titleCase(value: string) {
  return value.split("-").map((part) => part.slice(0, 1).toUpperCase() + part.slice(1)).join(" ");
}
