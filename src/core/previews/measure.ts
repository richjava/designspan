import type { Page } from "playwright";

export type ComponentMeasure =
  | { kind: "visible"; box: { x: number; y: number; width: number; height: number } }
  | { kind: "hidden" }
  | { kind: "empty" };

export async function measureComponentPreview(page: Page): Promise<ComponentMeasure> {
  const root = page.locator("[data-cockpit-preview]");
  await root.evaluate((el: HTMLElement) => el.scrollIntoView({ block: "nearest", inline: "nearest" }));
  return root.evaluate((el: HTMLElement) => {
    const rects: DOMRect[] = [];
    let sawContent = false;
    const stack: Node[] = Array.from(el.childNodes);
    while (stack.length) {
      const node = stack.pop()!;
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent?.trim()) sawContent = true;
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
        continue;
      }
      const child = node as HTMLElement;
      const style = getComputedStyle(child);
      const rect = child.getBoundingClientRect();
      let ancestorHidden = false;
      for (let parent: HTMLElement | null = child; parent; parent = parent.parentElement) {
        const parentStyle = getComputedStyle(parent);
        if (parentStyle.display === "none" || parentStyle.visibility === "hidden" || Number(parentStyle.opacity) === 0) {
          ancestorHidden = true;
          break;
        }
      }
      const clip = style.clip;
      let clipped = false;
      if (clip && clip !== "auto") {
        const match = /rect\(([^)]+)\)/.exec(clip);
        if (match) {
          const parts = (match[1] ?? "").split(",").map((part) => Number.parseFloat(part));
          const top = parts[0] ?? Number.NaN;
          const right = parts[1] ?? Number.NaN;
          const bottom = parts[2] ?? Number.NaN;
          const left = parts[3] ?? Number.NaN;
          clipped = [top, right, bottom, left].every((part) => Number.isFinite(part)) && right <= left && bottom <= top;
        }
      }
      if (!clipped && style.clipPath && style.clipPath !== "none" && /inset\(\s*50%/.test(style.clipPath)) clipped = true;
      if (ancestorHidden || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0 || rect.width < 1 || rect.height < 1 || clipped) {
        sawContent = true;
        continue;
      }
      sawContent = true;
      rects.push(rect);
      for (let i = child.childNodes.length - 1; i >= 0; i--) stack.push(child.childNodes[i]!);
    }
    if (!rects.length) return { kind: sawContent ? "hidden" : "empty" } as const;
    const x = Math.min(...rects.map((rect) => rect.left));
    const y = Math.min(...rects.map((rect) => rect.top));
    return {
      kind: "visible" as const,
      box: { x, y, width: Math.max(...rects.map((rect) => rect.right)) - x, height: Math.max(...rects.map((rect) => rect.bottom)) - y },
    };
  });
}

export function isClipCaptureError(message: string) {
  return /clipped area is either empty or outside/i.test(message);
}
