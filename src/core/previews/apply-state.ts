import type { Page } from "playwright";
import type { NodeState } from "../variations/states";

const INTERACTIVE = "a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])";

function hoverSelectors() {
  const selectors: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!("selectorText" in rule) || typeof rule.selectorText !== "string" || !rule.selectorText.includes(":hover")) continue;
      for (const part of rule.selectorText.split(",")) selectors.push(part.replaceAll(":hover", "").trim());
    }
  }
  return selectors.filter(Boolean);
}

async function contentTargets(page: Page, isComponent: boolean, includeHoverRules = false) {
  await page.evaluate(({ interactive, component, hoverRules, collectHover }) => {
    const chrome = (el: Element) => {
      if (el.closest("nav, [role='navigation']")) return true;
      const aside = el.closest("aside");
      return Boolean(aside?.querySelector("nav"));
    };
    const root = component ? document.querySelector("[data-cockpit-preview]") ?? document.body : document.body;
    const nodes = [...root.querySelectorAll(interactive)].filter((el): el is HTMLElement => el instanceof HTMLElement);
    const usable = component ? nodes : nodes.filter((el) => !chrome(el));
    const marked = new Set(usable.length ? usable : nodes);
    if (hoverRules) {
      for (const selector of collectHover) {
        try {
          for (const el of Array.from(root.querySelectorAll(selector))) {
            if (!(el instanceof HTMLElement)) continue;
            if (!component && chrome(el)) continue;
            marked.add(el);
          }
        } catch {}
      }
    }
    for (const el of marked) el.setAttribute("data-cockpit-interact", "");
  }, { interactive: INTERACTIVE, component: isComponent, hoverRules: includeHoverRules, collectHover: includeHoverRules ? await page.evaluate(hoverSelectors) : [] });
  return page.locator("[data-cockpit-interact]");
}

async function forcePseudo(page: Page, pseudo: string[]) {
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");
  const { nodeIds } = await session.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-cockpit-interact]" });
  for (const nodeId of nodeIds) await session.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: pseudo });
  return session;
}

export async function applyPreviewState(page: Page, state: NodeState, isComponent: boolean) {
  if (state === "default") return;
  await page.evaluate((next) => {
    document.documentElement.setAttribute("data-cockpit-state", next);
    document.querySelector("[data-cockpit-preview]")?.setAttribute("data-cockpit-state", next);
  }, state);
  const hoverLike = state === "hover" || state === "active";
  await contentTargets(page, isComponent, hoverLike);
  const first = page.locator(isComponent ? `[data-cockpit-preview] [data-cockpit-interact]` : "[data-cockpit-interact]").first();
  if (state === "hover") await forcePseudo(page, ["hover"]).catch(() => first.hover({ force: true }).catch(() => {}));
  else if (state === "focus") await first.focus().catch(() => {});
  else if (state === "active") await forcePseudo(page, ["hover", "active"]).catch(async () => {
    await first.hover({ force: true }).catch(() => {});
    await page.mouse.down().catch(() => {});
  });
  else if (state === "disabled") {
    await page.evaluate((component) => {
      const root = component ? document.querySelector("[data-cockpit-preview]") ?? document.body : document.body;
      const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
      for (const node of nodes) {
        if (node instanceof HTMLButtonElement || node instanceof HTMLInputElement || node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement || node instanceof HTMLFieldSetElement || node instanceof HTMLOptGroupElement || node instanceof HTMLOptionElement) {
          node.disabled = true;
        } else if (node instanceof HTMLAnchorElement) {
          node.setAttribute("aria-disabled", "true");
          node.removeAttribute("href");
        }
      }
    }, isComponent);
  }
  if (hoverLike) await page.waitForTimeout(180);
}
