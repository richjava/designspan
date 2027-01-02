# Agent Integration: Designspan

**Document:** `AGENT_INTEGRATION.md`\
**Status:** Draft for review\
**Version:** 0.2\
**Date:** 31 December 2026\
**Related documents:** `CONCEPTS.md`, `PRODUCT_REQUIREMENTS.md`, `UX_AND_INTERACTION.md`, `TECHNICAL_ARCHITECTURE.md`, `VARIATIONS_AND_GIT.md`

------------------------------------------------------------------------

## 1. Purpose

This document defines the contract between the cockpit and coding agents: what each side is responsible for, which operations the agent can call, and how the cockpit drives a coding agent.

## 2. Responsibilities

| Cockpit | Agent |
|---|---|
| Holds architecture, variations and history | Interprets the designer's request |
| Creates workspaces and commits | Decides the intended scope |
| Renders and captures previews | Edits source files |
| Integrates, undoes and applies | Writes preview harnesses |
| Enforces lifecycle rules | Follows the project's design system |
| | Reports what it changed |

The agent does not run Git commands that change repository state. It may read Git history and diffs.

## 3. Agent instructions

*REQ_045, REQ_049, REQ_050*

The cockpit gives the agent a fixed set of instructions covering:

- The purpose of the cockpit and the vocabulary in `CONCEPTS.md`.
- How to resolve scope and when to ask the designer.
- How to open a workspace and edit only inside it.
- How to create variations, refinements and duplicates. In cockpit-driven mode the coordinating agent creates the exploration and workers implement the variations.
- How to create a page or component that does not exist yet.
- Changing a shared component definition by default, or one usage when the designer asks.
- Confirming, hiding or reparenting an uncertain relationship.
- How to write preview harnesses that pass the host project's lint, including nested children and escaped JSX text.
- Inspecting the design-system files named by `get_context`, then respecting that design system, and focusing on the default state unless the request names another state.
- Reading `.cockpit/design-system.json`, staying inside a selected design-system container, creating tokens and specimens for an empty Foundations container, keeping product behaviour on the App canvas or Component library, asking when a Foundations request needs product UI, writing supporting specimens in the host design, and asking before changing product UI the designer did not request.
- Setup discovery: when configuration is missing, populate every node of the design system. Write the configuration, name Foundations source files and tokens, keep Iconography as Tokens and Icons, fill the Component library from components the app uses, including used primitives, keep unused library components, write a specimen for every library component that passes the host project's lint, and leave pages and layouts on the App canvas.
- Removing unused library components: when the designer asks, remove every library entry marked unused, including primitive pieces that only a kept parent uses, delete their specimens, leave the source files in the codebase, and do not add those unused entries back.
- Following exploration constraints on the request, such as layout, density and the aspects that may change.
- Implementing a named secondary state while keeping the default state intact.
- Keeping replies short.

In cockpit-driven mode these instructions are sent at the start of each session. For external mode they are also written to `.cockpit/AGENTS.md`, and the host project's `AGENTS.md` gets a short pointer to it.

## 4. Requests

*REQ_028, REQ_029, REQ_030, REQ_033, REQ_034, REQ_064, REQ_074, REQ_075*

Each request sent to the agent contains:

| Field | Meaning |
|---|---|
| `requestId` | Identifier for this request |
| `message` | The designer's text |
| `scope` | The selected node, variation or design-system container, or the application or design system |
| `kind` | Optional hint from a quick action, such as explore |
| `count` | Optional number of variations |
| `constraints` | Optional exploration constraints: keep the current layout, density, and the aspects that may change |
| `state` | Optional secondary state for this request. Omitted when the work targets the default state |

The agent decides the kind of work: direct edit, exploration, refinement, duplicate, undo or a question.

### 4.1 Scope resolution

1. The agent checks whether the message fits the given scope.
2. If it fits, the agent uses that scope.
3. If it points elsewhere and the agent is confident, the agent opens that target and says so in its report.
4. If the agent is not confident, it calls `ask_designer` with the candidate nodes and ends the run without editing.

The designer's answer is sent as a new request with the chosen scope.

## 5. Operations

*REQ_044, REQ_046*

Operations are exposed as in-process tools to the cockpit-driven agent, and through MCP and the command line to external agents. Every operation returns either a result or an error with a code and a readable message.

### 5.1 Reading context

| Operation | Returns |
|---|---|
| `get_context` | The current request, scope, project summary, a design-system summary of existing files, the design-system configuration summary, and the selected design-system container when that is the scope. Outside the cockpit, pass the designer's request as `message` |
| `get_architecture` | The architecture tree |
| `find_nodes` | Nodes matching a name or description |
| `get_node` | A node's source location, parent, children, other usages, preview status and any uncertain relationship |
| `get_variation` | A variation's status, brief, state, revisions, out-of-scope files and design-system files |
| `list_variations` | Open and archived variations for a node, including out-of-scope and design-system files |
| `get_preview` | The latest capture of a node or variation, so the agent can see the result |

### 5.2 Editing

| Operation | Effect |
|---|---|
| `open_workspace` | Opens an edit workspace for the design line or a variation and returns its path |
| `create_exploration` | Creates an exploration and its variation records for a page, layout, component or element |
| `duplicate_variation` | Creates a duplicate of a variation |
| `finish_edit` | Saves the workspace as a revision and returns remaining out-of-scope and design-system files |
| `abandon_edit` | Discards the edits in a workspace |

`open_workspace` takes the target and the node being changed. The cockpit uses the node to set the scope boundary and to show the building state on the right card.

### 5.3 Previews and metadata

| Operation | Effect |
|---|---|
| `set_preview_harness` | Saves a harness for a node on the design line |
| `update_node_metadata` | Adds, hides, renames, confirms or reparents a node, or sets route parameters |
| `refresh_preview` | Re-renders a preview and returns the result |

### 5.4 History and decisions

| Operation | Effect |
|---|---|
| `undo` / `redo` | Moves through revisions of the design line or a variation |
| `choose_variation` | Chooses a variation, only when the designer asked for it in this request |
| `discard_variation` | Discards a variation, only when the designer asked for it in this request |
| `archive_variation` | Archives a ready variation for later reference, only when the designer asked for it in this request |
| `restore_variation` | Restores an archived or discarded variation, only when the designer asked for it in this request |

Apply is available only from the cockpit interface.

### 5.5 Communication

| Operation | Effect |
|---|---|
| `report_progress` | Updates the status shown for the request |
| `ask_designer` | Shows a question with choices |
| `report_result` | Records the summary, resolved scope and any limitations |

## 6. Typical flows

### 6.1 Direct edit or refinement

1. `get_context`
2. `open_workspace` on the design line or the variation
3. Edit files
4. `finish_edit`
5. `report_result`

### 6.1.1 Create a missing page or component

*REQ_031*

1. `get_context` and `find_nodes` to confirm the page or component is not already in the architecture.
2. `open_workspace` on the design line for the application when creating a page, or for the parent node when adding a component.
3. Create the route or component and use a new component from its parent.
4. `finish_edit`, then `get_architecture` or `find_nodes`.
5. `report_result` with the new node id.

### 6.2 Exploration

1. `get_context`. Follow any constraints on the request, including layout, density, the aspects that may change, and the number of variations. If the request names a secondary state, implement that state.
2. `create_exploration` for a page, layout, component or element, with a short name and brief for each variation. The whole application is not a valid exploration scope. If nothing is selected, infer the node or ask.
3. In cockpit-driven mode, stop after creating the variations. The cockpit starts a worker agent for each unfinished variation and implements them in parallel.
4. In external mode, for each variation: `open_workspace`, edit, `finish_edit`
5. `report_result`

Each variation's card updates as soon as its edit is finished. A worker may open only its assigned variation. If files remain outside the scope, the cockpit gives one correction pass before the designer is told.

### 6.3 Revert

The agent calls `undo` on the target and confirms what was reverted.

### 6.4 Choose, discard, archive or restore

When the designer asks to choose, discard, archive or restore a variation, the agent identifies it and calls the matching operation. If it is unclear which variation is meant, the agent asks first. The result is the same as using the card or history actions and can be undone in the same way.

## 7. Guardrails

- `finish_edit` rejects changes to files the cockpit protects, such as `.git`.
- After each request, the design workspace is restored to the current revision, so edits made outside an opened workspace are discarded.
- If a run ends with an open workspace, the cockpit saves it when the run succeeded and abandons it otherwise.
- Out-of-scope changes returned by `finish_edit` give the agent one chance to correct them. In cockpit-driven mode the cockpit starts that correction if files remain, and the designer sees only what is still out of scope after it.
- Design-system files returned by `finish_edit`, `get_variation` and `list_variations` identify remaining changes that affect shared tokens or design-system components.
- Destructive operations require that the designer's request asked for them.

## 8. Agent adapter

*REQ_027, REQ_048*

The cockpit talks to agents through one interface:

| Method | Purpose |
|---|---|
| `ready` | Report whether the adapter can start, and any credential it needs |
| `start` | Create a session |
| `resume` | Continue a stored session |
| `send` | Send a request and stream events |
| `cancel` | Stop the current run |
| `dispose` | Release resources |

Events are normalised to text, readable progress, completion and failure.

The cockpit selects the adapter with `designspan start --agent`, `COCKPIT_AGENT`, or the `agent` field in `.cockpit/config.json`. Grok Build is the default. Passing `--agent` or `COCKPIT_AGENT` stores the choice for later starts.

## 9. Grok Build adapter

The first adapter uses `@cursor/sdk`.

- **Runtime:** local, with the working directory set to the folder holding the cockpit's worktrees.
- **Session:** one long-lived agent per design line. Its ID is stored and resumed on the next start. Exploration workers are short-lived agents started for that request and disposed when they finish.
- **Tools:** cockpit operations are supplied as in-process custom tools when the agent is created and again when it is resumed.
- **Model:** configurable, defaulting to automatic selection.
- **Authentication:** an API key from `CURSOR_API_KEY`, or from a `.env.local` or `.env` file in the host project or the cockpit's working directory. `.env.local` wins when both files are present. `.env.example` in the Designspan repository lists this key with the keys for the other agents. If none is found, the chat panel explains how to add one.
- **Project rules:** because the working directory is outside the host project, the cockpit reads the host project's `AGENTS.md` and passes it to the agent with the session instructions.
- **Errors:** failures to start are shown as an unavailable agent. Failures during a run mark the affected cards as failed.
- **Shutdown:** the agent is disposed when the cockpit stops.

## 9.1 Claude Code adapter

The Claude Code adapter uses `@anthropic-ai/claude-agent-sdk`.

- **Runtime:** local, with the working directory set to the folder holding the cockpit's worktrees.
- **Session:** one session per design line. A UUID is stored and resumed on the next start. Exploration workers are short-lived sessions.
- **Tools:** cockpit operations are supplied as an in-process MCP server created for that session.
- **Authentication:** `ANTHROPIC_API_KEY` in the environment or a `.env.local` or `.env` file, or a Claude Code sign-in on this machine. If neither is found, the chat panel explains how to add access.
- **Permissions:** the adapter runs unattended and allows the file tools the agent needs to edit an opened workspace.

## 9.2 Codex adapter

The Codex adapter uses `@openai/codex-sdk`.

- **Runtime:** local, with the working directory set to the folder holding the cockpit's worktrees. Git-repository checks are skipped because that folder is not itself a repository.
- **Session:** one thread per design line. The thread ID is stored after the first turn and resumed later. Exploration workers are short-lived threads.
- **Tools:** each session hosts a local MCP server that exposes the cockpit operations. Codex connects to that server over HTTP on the loopback interface.
- **Authentication:** `CODEX_API_KEY` or `OPENAI_API_KEY` in the environment or a `.env.local` or `.env` file, or a Codex sign-in on this machine. If none is found, the chat panel explains how to add access.
- **Sandbox:** workspace write, with command approval turned off so the cockpit can run unattended.

## 10. External mode

*REQ_047 (S2)*

An agent running outside the cockpit connects to the MCP server hosted by the cockpit, starts `designspan mcp` for a stdio MCP session, or calls `designspan op <name>`.

- The cockpit records the current selection so `get_context` returns that scope.
- The external agent passes the designer's request as `message` on `get_context`.
- Its edits go through `open_workspace` and `finish_edit`, so they are saved and shown like any others.
- The cockpit shows that an external agent is working. Cockpit chat queues further requests until that work finishes or is stopped.
- The MCP endpoint uses its own token, stored with the other cockpit connection details in the Git directory.

## 11. Design system

*REQ_049, REQ_050, REQ_051*

The agent inspects the project's tokens, styles and components before editing. `get_context` includes a summary of what the cockpit found on the current design: styling approach, UI libraries, and the paths of token, style, component and config files. The summary points to those files and does not copy their contents or write a duplicate file into the project. Changes to the design system itself are made only when the designer asks. When a variation changes those files, the cockpit labels it so the designer can see that before choosing.
