const TOOL_PROGRESS: Record<string, string> = {
  get_context: "Reading the request",
  get_architecture: "Reading the architecture",
  find_nodes: "Finding nodes",
  get_node: "Reading a node",
  get_variation: "Reading a variation",
  list_variations: "Listing variations",
  get_preview: "Looking at a preview",
  open_workspace: "Opening a workspace",
  create_exploration: "Creating variations",
  duplicate_variation: "Duplicating a variation",
  finish_edit: "Saving a revision",
  abandon_edit: "Discarding an unfinished edit",
  set_preview_harness: "Writing a preview harness",
  update_node_metadata: "Updating architecture metadata",
  refresh_preview: "Refreshing a preview",
  undo: "Undoing",
  redo: "Redoing",
  choose_variation: "Choosing a variation",
  discard_variation: "Discarding a variation",
  archive_variation: "Archiving a variation",
  restore_variation: "Restoring a variation",
  report_progress: "Working",
  ask_designer: "Asking a question",
  report_result: "Writing the result",
  read: "Reading files",
  edit: "Editing",
  grep: "Searching",
  glob: "Looking through files",
  ls: "Looking through files",
  shell: "Running a command",
  bash: "Running a command",
  write: "Editing",
};

export function progressForTool(event: { name: string; args?: unknown }) {
  let name = event.name;
  if (name === "mcp") {
    const args = event.args && typeof event.args === "object" ? (event.args as { toolName?: unknown; name?: unknown }) : {};
    name = typeof args.toolName === "string" ? args.toolName : typeof args.name === "string" ? args.name : "";
  }
  name = name.replace(/^custom-user-tools[./:_-]?/, "").replace(/^mcp__[^_]+__/, "");
  if (!name || name === "mcp") return "Working";
  return TOOL_PROGRESS[name] ?? TOOL_PROGRESS[name.toLowerCase()] ?? name.replace(/_/g, " ");
}
