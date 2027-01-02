// @vitest-environment jsdom
import { expect, it } from "vitest";
import { SITE_HIGHLIGHT_SCRIPT } from "../src/core/site-scope/highlight";

it("draws a Header outline without locking the page", async () => {
  document.body.innerHTML = `<span data-cockpit-node="page://Header" style="display:contents"><header class="header">Dashboard</header></span>`;
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
  window.eval(SITE_HIGHLIGHT_SCRIPT);
  const header = document.querySelector("header.header") as HTMLElement;
  header.getBoundingClientRect = () => ({ left: 10, top: 20, right: 210, bottom: 60, width: 200, height: 40, x: 10, y: 20, toJSON() {} }) as DOMRect;

  window.postMessage({ type: "cockpit-site-scope", id: "page://Header", definitionId: "components/header.tsx#Header", color: "rgb(194, 79, 60)" }, "*");
  await new Promise((resolve) => setTimeout(resolve, 50));

  const outline = document.querySelector("[data-cockpit-outline]") as HTMLElement | null;
  expect(outline).toBeTruthy();
  expect(outline?.style.outline).toBe("1px solid rgb(194, 79, 60)");
  expect(outline?.style.position).toBe("fixed");
  expect(header.getBoundingClientRect().width).toBe(200);

  window.postMessage({ type: "cockpit-site-scope", id: null }, "*");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(document.querySelector("[data-cockpit-outline]")).toBeNull();
});
