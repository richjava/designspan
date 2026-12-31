export const NODE_STATES = ["default", "hover", "focus", "active", "disabled", "loading", "empty", "error"] as const;

export type NodeState = (typeof NODE_STATES)[number];

export const NODE_STATE_LABELS: Record<NodeState, string> = {
  default: "Default state",
  hover: "Hover",
  focus: "Focus",
  active: "Active",
  disabled: "Disabled",
  loading: "Loading",
  empty: "Empty",
  error: "Error",
};

export function parseNodeState(value: unknown): NodeState {
  return NODE_STATES.includes(value as NodeState) ? (value as NodeState) : "default";
}

export function optionalNodeState(value: unknown): NodeState | undefined {
  const state = parseNodeState(value);
  return state === "default" ? undefined : state;
}

export function isSecondaryState(value: unknown): value is Exclude<NodeState, "default"> {
  return optionalNodeState(value) != null;
}

export function nodeStateLabel(state: NodeState = "default") {
  return NODE_STATE_LABELS[state];
}

export function describeNodeState(state?: NodeState) {
  if (!state || state === "default") return undefined;
  if (state === "hover" || state === "focus" || state === "active" || state === "disabled") {
    return `Focus this work on the ${state} state. The preview applies ${state} when it captures the result. Keep the default state intact.`;
  }
  return `Focus this work on the ${state} state. Make the preview show that ${state} presentation. Keep the default state intact.`;
}
