import { chromium } from "playwright";
import { expect, test } from "vitest";
import { measureComponentPreview } from "../src/core/previews/measure";
import { settlePreview } from "../src/core/previews/settle";

const pageHtml = `<!doctype html>
<html>
  <head>
    <style>
      .page-transition { opacity: 0; }
      .page-transition-enter { animation: pageFadeIn 0.3s ease-out forwards; }
      @keyframes pageFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) {
        .page-transition, .page-transition-enter { animation: none !important; }
      }
    </style>
  </head>
  <body>
    <header>Header</header>
    <main><div class="page-transition page-transition-enter">Hero image and page content</div></main>
    <script>
      requestAnimationFrame(() => {
        setTimeout(() => document.querySelector(".page-transition")?.classList.add("page-transition-enter"), 40);
      });
    </script>
  </body>
</html>`;

async function launch() {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!(error as Error).message.includes("Executable doesn't exist")) throw error;
    return chromium.launch({ channel: "chrome" });
  }
}

test("capture settlement shows page content that starts hidden for an entrance animation", async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(pageHtml, { waitUntil: "load" });
    await settlePreview(page, "");
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(false);
    expect(await page.locator(".page-transition").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    expect(await page.locator("main").innerText()).toContain("Hero image and page content");
  } finally {
    await browser.close();
  }
}, 30_000);

test("component measurement reports empty and visually hidden renders", async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(`<!doctype html><html><body>
      <div data-cockpit-preview></div>
    </body></html>`);
    expect(await measureComponentPreview(page)).toEqual({ kind: "empty" });

    await page.setContent(`<!doctype html><html><body>
      <style>
        .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
      </style>
      <div data-cockpit-preview><a class="sr-only" href="#main">Skip to content</a></div>
    </body></html>`);
    expect(await measureComponentPreview(page)).toEqual({ kind: "hidden" });

    await page.setContent(`<!doctype html><html><body>
      <div data-cockpit-preview><section style="width: 200px; height: 80px">Visible card</section></div>
    </body></html>`);
    const measured = await measureComponentPreview(page);
    expect(measured.kind).toBe("visible");
    if (measured.kind === "visible") {
      expect(measured.box.width).toBeGreaterThan(100);
      expect(measured.box.height).toBeGreaterThan(40);
    }
  } finally {
    await browser.close();
  }
}, 30_000);
