import { describe, expect, it } from "vitest";
import { constraintSummary, constraintsFromSettings, describeConstraints, DEFAULT_SETTINGS, exploreLabel, exploreMessage, parseConstraints, requestSummary } from "../src/core/requests/constraints";

describe("constraints", () => {
  it("keeps only structured limits that differ from the defaults", () => {
    expect(parseConstraints(undefined)).toBeUndefined();
    expect(parseConstraints({ layout: "change", density: "keep", mayChange: ["layout", "spacing", "typography", "colour", "content"] })).toBeUndefined();
    expect(parseConstraints({ layout: "keep", density: "compact", mayChange: ["spacing", "colour", "unknown"] })).toEqual({
      layout: "keep",
      density: "compact",
      mayChange: ["spacing", "colour"],
    });
    expect(parseConstraints({ layout: "keep", mayChange: ["layout", "content"] })).toEqual({ layout: "keep", mayChange: ["content"] });
  });

  it("describes constraints for the agent and the composer", () => {
    const settings = { ...DEFAULT_SETTINGS, layout: "keep" as const, density: "compact" as const, mayChange: ["spacing", "colour"] as ("spacing" | "colour")[], count: 4 };
    expect(constraintsFromSettings(settings)).toEqual({ layout: "keep", density: "compact", mayChange: ["spacing", "colour"] });
    expect(describeConstraints(constraintsFromSettings(settings))).toBe("Keep the current layout. Density: compact. May change: spacing, colour.");
    expect(constraintSummary(settings)).toBe("4 options · Keep layout · Compact · May change spacing, colour");
    expect(exploreLabel(4)).toBe("Show 4 options");
    expect(exploreMessage(4)).toBe("Show me four options for this.");
    expect(exploreMessage(3, "hover")).toBe("Show me three hover options for this.");
    expect(requestSummary(settings, "hover")).toBe("Hover · 4 options · Keep layout · Compact · May change spacing, colour");
  });
});
