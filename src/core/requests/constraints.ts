export const LAYOUTS = ["keep", "change"] as const;
export const DENSITIES = ["keep", "compact", "comfortable", "spacious"] as const;
export const ASPECTS = ["layout", "spacing", "typography", "colour", "content"] as const;
export const COUNTS = [2, 3, 4, 5] as const;

export type LayoutConstraint = (typeof LAYOUTS)[number];
export type DensityConstraint = (typeof DENSITIES)[number];
export type Aspect = (typeof ASPECTS)[number];

export interface ExplorationConstraints {
  layout?: LayoutConstraint;
  density?: DensityConstraint;
  mayChange?: Aspect[];
}

export interface ConstraintSettings {
  layout: LayoutConstraint;
  density: DensityConstraint;
  mayChange: Aspect[];
  count: number;
}

export const DEFAULT_SETTINGS: ConstraintSettings = {
  layout: "change",
  density: "keep",
  mayChange: [...ASPECTS],
  count: 3,
};

const COUNT_WORDS: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five" };

export function parseConstraints(value: unknown): ExplorationConstraints | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const layout = LAYOUTS.includes(raw.layout as LayoutConstraint) ? (raw.layout as LayoutConstraint) : undefined;
  const density = DENSITIES.includes(raw.density as DensityConstraint) ? (raw.density as DensityConstraint) : undefined;
  const listed = Array.isArray(raw.mayChange) ? raw.mayChange : undefined;
  const mayChange = listed ? ASPECTS.filter((aspect) => listed.includes(aspect)) : undefined;
  const constraints: ExplorationConstraints = {};
  if (layout === "keep") constraints.layout = "keep";
  if (density && density !== "keep") constraints.density = density;
  if (mayChange && mayChange.length !== ASPECTS.length) constraints.mayChange = mayChange;
  if (constraints.layout === "keep" && constraints.mayChange) constraints.mayChange = constraints.mayChange.filter((aspect) => aspect !== "layout");
  return Object.keys(constraints).length ? constraints : undefined;
}

export function constraintsFromSettings(settings: ConstraintSettings): ExplorationConstraints | undefined {
  return parseConstraints({ layout: settings.layout, density: settings.density, mayChange: settings.mayChange });
}

export function describeConstraints(constraints?: ExplorationConstraints): string | undefined {
  if (!constraints) return undefined;
  const parts: string[] = [];
  if (constraints.layout === "keep") parts.push("Keep the current layout.");
  if (constraints.density) parts.push(`Density: ${constraints.density}.`);
  if (constraints.mayChange) parts.push(constraints.mayChange.length ? `May change: ${constraints.mayChange.join(", ")}.` : "Keep layout, spacing, typography, colour and content as they are.");
  return parts.join(" ") || undefined;
}

export function constraintSummary(settings: ConstraintSettings): string | undefined {
  const constraints = constraintsFromSettings(settings);
  const parts: string[] = [];
  if (settings.count !== DEFAULT_SETTINGS.count) parts.push(`${settings.count} options`);
  if (constraints?.layout === "keep") parts.push("Keep layout");
  if (constraints?.density) parts.push(constraints.density[0]!.toUpperCase() + constraints.density.slice(1));
  if (constraints?.mayChange) parts.push(constraints.mayChange.length ? `May change ${constraints.mayChange.join(", ")}` : "No aspects may change");
  return parts.length ? parts.join(" · ") : undefined;
}

export function requestSummary(settings: ConstraintSettings, state?: string): string | undefined {
  const parts = [state && state !== "default" ? state[0]!.toUpperCase() + state.slice(1) : undefined, constraintSummary(settings)].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

export function exploreMessage(count: number, state?: string): string {
  const word = COUNT_WORDS[count] ?? String(count);
  return state && state !== "default" ? `Show me ${word} ${state} options for this.` : `Show me ${word} options for this.`;
}

export function exploreLabel(count: number): string {
  return `Show ${count} options`;
}
