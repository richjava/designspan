export const SITE_HIGHLIGHT_PATH = "/__cockpit/site-highlight.js";

export const SITE_HIGHLIGHT_SCRIPT = `(() => {
  const KEY = "data-cockpit-outline";
  let current = null;

  function clear() {
    document.querySelectorAll("[" + KEY + "]").forEach((node) => node.remove());
  }

  function rects(el) {
    const style = el instanceof Element ? getComputedStyle(el) : null;
    if (style && style.display === "contents") return [...el.children].flatMap(rects);
    if (!(el instanceof Element)) return [];
    const box = el.getBoundingClientRect();
    if (box.width || box.height) return [box];
    return [...el.children].flatMap(rects);
  }

  function union(boxes) {
    if (!boxes.length) return null;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const box of boxes) {
      left = Math.min(left, box.left);
      top = Math.min(top, box.top);
      right = Math.max(right, box.right);
      bottom = Math.max(bottom, box.bottom);
    }
    return { left, top, width: right - left, height: bottom - top };
  }

  function marksFor(id, definitionId) {
    const exact = [...document.querySelectorAll('[data-cockpit-node="' + CSS.escape(id) + '"]')];
    if (exact.length) return exact;
    if (!definitionId) return [];
    return [...document.querySelectorAll('[data-cockpit-node="' + CSS.escape("def:" + definitionId) + '"]')];
  }

  function draw(id, definitionId, color) {
    clear();
    if (!id || id === "app") return;
    for (const mark of marksFor(id, definitionId)) {
      const box = union(rects(mark));
      if (!box || (!box.width && !box.height)) continue;
      const outline = document.createElement("div");
      outline.setAttribute(KEY, "");
      Object.assign(outline.style, {
        position: "fixed",
        left: box.left + "px",
        top: box.top + "px",
        width: box.width + "px",
        height: box.height + "px",
        outline: "1px solid " + (color || "currentColor"),
        outlineOffset: "0px",
        pointerEvents: "none",
        zIndex: "2147483646",
        boxSizing: "border-box",
      });
      document.documentElement.appendChild(outline);
    }
  }

  function redraw() {
    try {
      if (!document.documentElement) return;
      observer.disconnect();
      try {
        if (current?.id) draw(current.id, current.definitionId, current.color || current.colour);
        else clear();
      } finally {
        watch();
      }
    } catch {
      return;
    }
  }

  function watch() {
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  }

  const observer = new MutationObserver(redraw);

  window.addEventListener("message", (event) => {
    if (event.data?.type !== "cockpit-site-scope") return;
    current = event.data;
    redraw();
  });
  window.addEventListener("scroll", redraw, true);
  window.addEventListener("resize", redraw);
  watch();
})();
`;

export function injectSiteHighlight(html: string) {
  if (html.includes(SITE_HIGHLIGHT_PATH)) return html;
  const tag = `<script src="${SITE_HIGHLIGHT_PATH}"></script>`;
  return html.includes("</body>") ? html.replace("</body>", `${tag}</body>`) : html + tag;
}
