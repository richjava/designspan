import type { ArchitectureModel } from "../../../core/architecture/types";
import { variationKey, type VariationView } from "../../../core/variations/types";

export const CARD_WIDTH = 240;
export const CARD_HEIGHT = 196;
export const ROOT_HEIGHT = 64;
const GAP_X = 96;
const GAP_Y = 32;
export const VARIATION_HEIGHT = 228;
const VARIATION_INDENT = 40;

export interface Placed {
  id: string;
  x: number;
  y: number;
  parentId: string | null;
  variation?: VariationView;
}

export const cardHeight = (model: ArchitectureModel, id: string) => (id === model.rootId ? ROOT_HEIGHT : CARD_HEIGHT);

function orderVariations(list: VariationView[]) {
  const ids = new Set(list.map((v) => v.id));
  const out: { v: VariationView; depth: number; parent: string | null }[] = [];
  const add = (parent: string | null, depth: number) => {
    for (const v of list) {
      const p = v.parentId && ids.has(v.parentId) ? v.parentId : null;
      if (p !== parent) continue;
      out.push({ v, depth, parent });
      add(v.id, depth + 1);
    }
  };
  add(null, 1);
  return out;
}

export function layoutTree(model: ArchitectureModel, expanded: Set<string>, variations: VariationView[] = []): Placed[] {
  const out: Placed[] = [];
  let cursor = 0;
  const place = (id: string, depth: number, parentId: string | null): number => {
    const node = model.nodes[id]!;
    const kids = depth === 0 || expanded.has(id) ? node.children : [];
    const own = orderVariations(variations.filter((v) => v.nodeId === id));
    const x = depth * (CARD_WIDTH + GAP_X);
    let y: number;
    if (kids.length) {
      const ys = kids.map((k) => place(k, depth + 1, id));
      y = (ys[0]! + ys[ys.length - 1]!) / 2;
    } else {
      y = cursor;
      cursor += CARD_HEIGHT + GAP_Y;
    }
    out.push({ id, x, y: y + (CARD_HEIGHT - cardHeight(model, id)) / 2, parentId });
    if (own.length) {
      let vy = y + CARD_HEIGHT + GAP_Y;
      for (const { v, depth: d, parent } of own) {
        out.push({ id: variationKey(v.id), x: x + VARIATION_INDENT * Math.min(d, 2), y: vy, parentId: parent ? variationKey(parent) : id, variation: v });
        vy += VARIATION_HEIGHT + GAP_Y / 2;
      }
      cursor = Math.max(cursor, vy + GAP_Y / 2);
    }
    return y;
  };
  place(model.rootId, 0, null);
  return out;
}

export function defaultExpanded(model: ArchitectureModel) {
  return new Set(model.nodes[model.rootId]!.children);
}

export function ancestors(model: ArchitectureModel, id: string) {
  const list: string[] = [];
  for (let p = model.nodes[id]?.parentId; p; p = model.nodes[p]?.parentId) list.push(p);
  return list;
}

export const variationCount = (n: number) => `${n} ${n === 1 ? "variation" : "variations"}`;

export function variationCounts(model: ArchitectureModel, variations: VariationView[]) {
  const own: Record<string, number> = {};
  const inside: Record<string, number> = {};
  for (const v of variations) {
    own[v.nodeId] = (own[v.nodeId] ?? 0) + 1;
    for (const p of ancestors(model, v.nodeId)) inside[p] = (inside[p] ?? 0) + 1;
  }
  return { own, inside };
}

export function neighbour(model: ArchitectureModel, id: string | null, key: string): string | null {
  if (!id) return model.nodes[model.rootId]!.children[0] ?? null;
  const node = model.nodes[id];
  if (!node?.parentId) return null;
  const siblings = model.nodes[node.parentId]!.children;
  const i = siblings.indexOf(id);
  switch (key) {
    case "ArrowLeft":
      return node.parentId === model.rootId ? null : node.parentId;
    case "ArrowRight":
      return node.children[0] ?? null;
    case "ArrowUp":
      return siblings[i - 1] ?? null;
    case "ArrowDown":
      return siblings[i + 1] ?? null;
    default:
      return null;
  }
}
