import { expect, test } from "vitest";
import { DEFAULT_VIEWPORT, parseViewport, viewportId, viewportKey, viewportLabel } from "../src/core/previews/viewport";

test("named viewport sizes parse from ids and dimensions", () => {
  expect(parseViewport("mobile")).toEqual({ width: 390, height: 844 });
  expect(parseViewport("768x1024")).toEqual({ width: 768, height: 1024 });
  expect(parseViewport({ width: 1280, height: 800 })).toEqual(DEFAULT_VIEWPORT);
  expect(parseViewport("unknown")).toEqual(DEFAULT_VIEWPORT);
  expect(viewportId({ width: 390, height: 844 })).toBe("mobile");
  expect(viewportKey(DEFAULT_VIEWPORT)).toBe("1280x800");
  expect(viewportLabel({ width: 390, height: 844 })).toBe("390 × 844");
});
