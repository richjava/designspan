import { expect, test } from "vitest";
import { describeNodeState, nodeStateLabel, optionalNodeState, parseNodeState } from "../src/core/variations/states";

test("secondary states parse, label and describe", () => {
  expect(parseNodeState("hover")).toBe("hover");
  expect(parseNodeState("viewport")).toBe("default");
  expect(optionalNodeState("default")).toBeUndefined();
  expect(optionalNodeState("empty")).toBe("empty");
  expect(nodeStateLabel("default")).toBe("Default state");
  expect(nodeStateLabel("focus")).toBe("Focus");
  expect(describeNodeState("default")).toBeUndefined();
  expect(describeNodeState("hover")).toContain("preview applies hover");
  expect(describeNodeState("error")).toContain("preview show that error");
});
