# Decisions: Designspan

**Document:** `DECISIONS.md`\
**Status:** Living record\
**Version:** 0.1\
**Date:** 30 December 2026

------------------------------------------------------------------------

## Purpose

This is the record of significant product and technical decisions. New decisions are appended with the next ID. A decision that is replaced is marked superseded and points to its replacement.

## DEC_001 --- Code is the design

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The cockpit shows rendered output of the actual application code.
- **Reason:** Closes the gap between design and implementation.
- **Alternatives:** A separate design representation.
- **Consequences:** Previews must run real code with its dependencies.

## DEC_002 --- Primary audience is developers who design

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The product is built first for developers who make design decisions.
- **Reason:** They own the code and can adopt a local developer tool.
- **Alternatives:** Product designers; agencies.
- **Consequences:** A local npm package and developer-oriented workflow come first.

## DEC_003 --- Visual tree on the canvas

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The canvas shows a left-to-right tree of previews, with variations branching from their node.
- **Reason:** Keeps structure and appearance in one view.
- **Alternatives:** A navigation tree with a separate single-node canvas; top-to-bottom layout.
- **Consequences:** The canvas needs automatic layout and collapsing.

## DEC_004 --- Cockpit-driven chat first

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The cockpit drives an existing coding agent, and external agents use the same contract later.
- **Reason:** Gives a single, uninterrupted workspace.
- **Alternatives:** External agent only.
- **Consequences:** Requires an agent adapter and a shared agent contract.

## DEC_005 --- Grok Build as the first agent

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The first agent adapter uses the Grok Build SDK with a local runtime.
- **Reason:** Runs locally against the cockpit's workspaces.
- **Alternatives:** Other coding agents.
- **Consequences:** Users need a Grok Build API key.

## DEC_006 --- The cockpit owns Git operations

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The package creates commits, integrates and cleans up. The agent edits files.
- **Reason:** Safety rules can be enforced.
- **Alternatives:** Letting the agent run Git directly.
- **Consequences:** Agent operations must cover every version-control action.

## DEC_007 --- Design line and autosave

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Work happens on a cockpit-managed design line that includes uncommitted changes, and every change is saved as a revision.
- **Reason:** Removes Git steps from the design flow.
- **Alternatives:** Committing directly to the user's branch; asking the user to commit first.
- **Consequences:** Requires private refs and worktrees.

## DEC_008 --- Apply creates one commit

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Applying writes one commit of design changes to the source branch.
- **Reason:** Gives a clean, reviewable result.
- **Alternatives:** Leaving changes uncommitted.
- **Consequences:** Overlap with uncommitted work may need the user's input.

## DEC_009 --- Refinements are revisions

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** A refinement updates the same variation and saves a hidden revision.
- **Reason:** Keeps the canvas simple while allowing undo.
- **Alternatives:** A new child variation for each refinement.
- **Consequences:** History is stored per variation.

## DEC_010 --- Duplicate for branching a variation

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** A separate alternative based on a variation is created with Duplicate.
- **Reason:** A widely understood term.
- **Alternatives:** Fork.
- **Consequences:** Duplicates record their parent variation.

## DEC_011 --- Choosing clears other variations

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Choosing a variation integrates it and clears the others in one undoable action.
- **Reason:** Fewer steps.
- **Alternatives:** Keeping the others until cleared.
- **Consequences:** Undo must restore the whole action.

## DEC_012 --- Chat can choose and discard

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Variations can be chosen or discarded through chat.
- **Reason:** Keeps the user in the conversation.
- **Alternatives:** Card actions only.
- **Consequences:** The agent must confirm which variation is meant when unclear.

## DEC_013 --- Inferred scope

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The agent may act on an inferred scope when confident and asks otherwise.
- **Reason:** Reduces friction.
- **Alternatives:** Always using the selection.
- **Consequences:** The resolved scope is reported and changes are undoable.

## DEC_014 --- Shared components change everywhere

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** A variation of a shared component changes its definition by default.
- **Reason:** Matches how components work in code.
- **Alternatives:** Changing only one usage.
- **Consequences:** Other usages should be shown to the user.

## DEC_015 --- Next.js App Router only for the MVP

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The MVP supports Next.js with the App Router and TypeScript.
- **Reason:** Keeps the first release focused.
- **Alternatives:** Supporting several frameworks.
- **Consequences:** Framework code stays behind an adapter.

## DEC_016 --- Reused render workspaces

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** A small pool of dev servers renders variations, and captures are cached.
- **Reason:** Limits memory and start-up cost.
- **Alternatives:** One dev server per variation.
- **Consequences:** Depends on fast reloads when switching commits.

## DEC_017 --- Preview routes live only in worktrees

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Component previews use a route mounted inside cockpit worktrees.
- **Reason:** Leaves the host project untouched.
- **Alternatives:** Adding routes to the host app; a separate bundler.
- **Consequences:** Mounted files must be excluded from commits.

## DEC_018 --- Cockpit design system on UI SDK

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The cockpit has its own Figma-inspired design system built on UI SDK and Tailwind CSS.
- **Reason:** Gives a polished, consistent interface from the start.
- **Alternatives:** shadcn/ui components; an off-the-shelf component library.
- **Consequences:** UI SDK is in beta, so it is pinned and wrapped.

## DEC_019 --- System theme and blue accent

**Date:** 30 December 2026 · **Status:** Superseded by DEC_064

- **Decision:** The cockpit follows the system theme by default, and the accent colour is blue.
- **Reason:** Matches the user's environment and gives a familiar selection colour.
- **Alternatives:** Defaulting to dark; another accent colour.
- **Consequences:** The accent is a token, so it can be changed later.

## DEC_020 --- Cloned dependencies and separate render worktrees

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Render worktrees use a copy-on-write clone of `node_modules` and are never used to create commits.
- **Reason:** Turbopack rejects symlinked dependencies, and the Next.js dev server writes files into the project.
- **Alternatives:** Symlinks with a modified Next config; a full install per worktree.
- **Consequences:** Cloning takes several seconds on large projects. See `VALIDATION.md`.

## DEC_021 --- In-process tools for the cockpit-driven agent

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The Grok Build adapter exposes cockpit operations as in-process custom tools.
- **Reason:** They run inside the cockpit process without a separate server.
- **Alternatives:** A local MCP server.
- **Consequences:** An MCP server is still needed for external agents in Stage 2.

## DEC_022 --- Undo boundaries and retained choices

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Undo stops at Apply and at changes brought in from outside the cockpit. Variations cleared by a choice are kept for as long as that choice can be undone.
- **Reason:** Undoing past a new snapshot would mix the developer's own work into the design, and undoing a choice must restore every cleared variation.
- **Alternatives:** Allowing undo across Apply; cleaning up cleared variations on the next start.
- **Consequences:** Cleared variations stay stored until the design is applied or refreshed with outside changes.

## DEC_023 --- API key from the environment

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The cockpit reads the Grok Build API key from `CURSOR_API_KEY`, or from a `.env.local` or `.env` file in the host project or the directory where the cockpit was started. `.env.local` wins when both files are present. The same files supply the Claude Code and Codex keys.
- **Reason:** Local development already keeps the key in `.env` or `.env.local`, and the key must not be stored in the project.
- **Alternatives:** The operating system's credential store; reading only `.env`.
- **Consequences:** Starting the cockpit from a directory without the key leaves chat unavailable until the key is provided.

## DEC_024 --- Building animation on working cards

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Cards being edited or built use a shimmer, a travelling border glow and a pulse on the incoming connection. Reduced motion uses a static highlight. The cards start this treatment as soon as a request begins, not only after a workspace is opened.
- **Reason:** The building state is the main signal that the agent is working, and it should appear immediately.
- **Alternatives:** A badge alone; waiting until the agent opens a workspace.
- **Consequences:** Chat state includes the nodes and variations currently being worked on.

## DEC_025 --- Context previews

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The enlarged preview can switch among isolated, parent and page context. A context preview renders the resolved parent or page at the same commit as the isolated preview. Canvas cards stay isolated.
- **Reason:** Stage 2 needs a variation to be judged in its page context, without changing chat scope.
- **Alternatives:** Rendering every context on the canvas; a separate context page.
- **Consequences:** Preview requests carry a context. Captures remain keyed so an unchanged parent or page is not rendered twice. DEC_080 withdraws the comparison overlay.

## DEC_026 --- Live previews in the enlarged overlay

**Date:** 30 December 2026 · **Status:** Superseded by DEC_079

- **Decision:** The enlarged preview can switch from the capture to a live preview. The live preview loads the same page or harnessed component route, at the same commit, from the render workspace's dev server. Comparison stays on captures.
- **Reason:** A still image is enough to scan the tree. Judging a design needs the running implementation, including clicks and in-page state.
- **Alternatives:** Replacing every capture with a live iframe; a separate live-preview window.
- **Consequences:** Opening Live starts or reuses the matching render server. A variation live preview holds that render workspace until Live is closed. Embedding goes through the live preview proxy in DEC_077.

## DEC_027 --- Shared component usages

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** Selecting a shared component shows its other usages in the chat scope, marks visible cards of those usages, and expands the outline and canvas so the other usages can be reached. A change still applies to the definition unless the designer asks for one usage.
- **Reason:** The designer needs to see that a change will affect more than the selected card before asking for it.
- **Alternatives:** Showing only a count; merging usages into one node.
- **Consequences:** Discovery keeps one node per usage, linked by component definition. The agent receives the other usages with the selected scope.

## DEC_028 --- Uncertain discovery

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** When discovery cannot confirm a relationship, the node stays in the tree and is marked uncertain. The designer can confirm or hide it from chat. The agent can confirm, hide or reparent it through metadata. Those corrections are design-line revisions, so they can be undone.
- **Reason:** Incomplete discovery should be visible and correctable without requiring the designer to edit architecture files.
- **Alternatives:** Omitting unresolved tags; requiring the agent to repair every uncertain node before the designer can continue.
- **Consequences:** An uncertain component has no confirmed definition, so its preview stays unavailable until discovery or a harness can resolve it. Identifier aliases such as `const Slot = Promo` are followed so they are not marked uncertain. Components defined with `forwardRef` or `memo` are resolved. A local alias of a library component, such as an icon chosen from data, is omitted. A runtime lookup that cannot be pinned to a host or library component stays uncertain.

## DEC_029 --- Creating a missing page or component

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** The designer asks in chat for a page or component that does not exist. The agent creates it on the design line. After the revision is saved, discovery adds the new node and the cockpit selects it.
- **Reason:** Creating something new is part of designing the application, and the architecture should come from the implemented code.
- **Alternatives:** A placeholder node before the code exists; a separate create form in the cockpit.
- **Consequences:** A new component appears only after a parent uses it. After the request finishes, the cockpit selects the reported node, or the new page if the agent omitted the id.

## DEC_030 --- Decision history after cleanup

**Date:** 30 December 2026 · **Status:** Accepted

- **Decision:** When an exploration is finished, the cockpit writes a decision record with the brief, baseline, agent reports, outcome and captures. The selected node shows those records, and every usage of a shared component shows the same history. Undoing the choice removes the record until the choice is redone. Cleanup of variation workspaces leaves the record and its captures in place.
- **Reason:** The designer needs to see how the current design was reached after the temporary variation workspaces are gone.
- **Alternatives:** Keeping cleaned variation workspaces indefinitely; reconstructing history only from chat messages.
- **Consequences:** An open exploration is not listed as past history. A capture is kept when one was rendered; otherwise the record still shows the brief, report and outcome.

## DEC_031 --- External agents use the running cockpit

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** External agents call the same operations through the cockpit MCP endpoint, `cockpit mcp`, or `cockpit op`. The UI posts the current selection so `get_context` can return it. The first external operation starts a request; `report_result` ends it. Cockpit chat and external work do not run at the same time.
- **Reason:** The designer can keep using their own coding agent while the cockpit remains the place that holds scope, workspaces and previews.
- **Alternatives:** Letting an external agent edit the design line directly; requiring the cockpit chat for every change.
- **Consequences:** The cockpit must be running. Choose and discard still require that the designer's request asked for them.

## DEC_032 --- Design-system changes are labelled on the variation

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** A variation is identified as a design-system change when it edits shared token or global-style files, or files under `components/ui` or `design-system`. The card carries a **Design system** label, and selecting the variation lists those files in chat before Choose. Changing an in-scope shared application component is not, by itself, a design-system change.
- **Reason:** Design-system changes reach beyond the node being explored, so the designer should see them before integrating a variation.
- **Alternatives:** Treating every shared component as the design system; blocking Choose until a confirmation dialog is accepted.
- **Consequences:** The label uses file-path heuristics. Token summaries for the agent are provided by REQ_050.

## DEC_033 --- Keyboard and assistive technology access

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The cockpit adds skip links and landmarks for Architecture, Canvas and Chat. Canvas cards are named by path and status. Outline rows include working, uncertain, unavailable and variation status in their accessible names. Closing an enlarged preview returns focus to the card.
- **Reason:** Stage 2 requires the cockpit to be operable by keyboard and usable with assistive technology.
- **Alternatives:** Relying on the outline tree alone.
- **Consequences:** Node search remains a later outline feature. Duplicate card names are distinguished by path.

## DEC_034 --- Keyboard shortcuts are listed in the cockpit

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The cockpit lists its current keyboard shortcuts in a dialog opened from a top-bar control and from `?`. The sheet uses Mac or Windows/Linux modifier labels for the current machine, and it omits shortcuts that are not implemented yet. `?` typed in chat stays in the message. Closing the sheet returns focus to where it was.
- **Reason:** The shortcuts already work, but they lived only in the documentation. Designers need a way to discover them while using the cockpit.
- **Alternatives:** A help menu that opens the documentation; listing unimplemented shortcuts such as node search.
- **Consequences:** The sheet is updated when a shortcut is added or changed. Node search stays off the list until it is implemented.

## DEC_035 --- Outline search jumps to a node

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The outline has a search field that jumps to a node by name or path. Results use the node path so duplicate names can be told apart. Cmd/Ctrl+K focuses the field, including from chat. Choosing a result selects and reveals that node on the canvas.
- **Reason:** Stage 2 completes the MVP outline with node search, including the documented shortcut.
- **Alternatives:** Filtering the outline tree in place; a separate command palette.
- **Consequences:** The shortcut sheet lists Cmd/Ctrl+K. Variations are not search results; search selects architecture nodes.

## DEC_036 --- Outside changes are watched while the cockpit is open

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** While the cockpit is open, it watches the host project's working tree and source branch. Outside changes are brought into the design line as a revision, the snapshot is updated, and the architecture and previews refresh. A conflict is reported and both sides stay intact. A design-line edit delays that bring-in until the edit finishes. Manual refresh remains available.
- **Reason:** Stage 2 completes REQ_008 so the canvas stays current when the developer edits the project outside the cockpit.
- **Alternatives:** Refresh only on start and from the outline button; polling without a file watch.
- **Consequences:** The working tree is still changed only by Apply. Removed nodes are named in the top-bar warning.

## DEC_037 --- Theme is a compact header menu

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The top bar uses a single theme icon that opens a menu of System, Light and Dark, instead of a three-part segmented control.
- **Reason:** The segmented control took more header space than a setting that is changed infrequently.
- **Alternatives:** Keeping the segmented control; cycling theme on each click of the icon.
- **Consequences:** The current theme is shown by the icon, and the menu remains keyboard and agent operable.

## DEC_038 --- Preview harnesses are generated from component types

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** When a component needs props and has no harness, the cockpit writes a generated harness with sample values derived from the TypeScript types. Generated harnesses stay in the render workspace and are not saved as a design revision. A harness written by the agent or designer is kept.
- **Reason:** Stage 2 completes REQ_012 so isolated previews appear without asking the agent first.
- **Alternatives:** Asking the agent to write every missing harness; rendering with empty props and hoping it works.
- **Consequences:** Complex props or missing providers can still fail, and Fix preview remains available. Generated sample content is representative rather than copied from the page. DEC_093 nests required children in those generated harnesses.

## DEC_039 --- Theme control matches other top-bar icons

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The theme menu trigger uses the same ghost icon-button style as Keyboard shortcuts.
- **Reason:** A bordered theme button stood out from the other top-bar icons without adding meaning.
- **Alternatives:** Keeping a bordered trigger; using a labeled Theme button.
- **Consequences:** The current theme is still shown by the icon, and the menu remains the way to change it.

## DEC_040 --- Exploration variations are implemented in parallel

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** After a cockpit-driven exploration is created, the cockpit starts a worker agent for each unfinished variation and implements them at the same time. A coordinator that already finished a variation is left alone. External agents still implement variations themselves.
- **Reason:** Stage 2 completes REQ_029 so several options appear sooner than one-after-another implementation.
- **Alternatives:** Keeping sequential implementation in the coordinating conversation; asking the coordinator to open every workspace and edit them together.
- **Consequences:** Each worker is limited to its assigned variation. Stopping a request cancels the coordinator and the workers.

## DEC_041 --- Out-of-scope changes get one correction before the designer is told

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** After a cockpit-driven edit, if files remain outside the scope, the cockpit asks the agent to correct them once. The designer sees out-of-scope files only after that pass.
- **Reason:** Stage 2 completes REQ_037 so stray changes are fixed before they become a card warning.
- **Alternatives:** Listing out-of-scope files as soon as the edit is saved; rejecting the edit until it is in scope.
- **Consequences:** A correction that does not finish still leaves the remaining files on the card. External agents are still expected to correct their own edits.

## DEC_042 --- Developer details stay behind a closed panel

**Date:** 31 December 2026 · **Status:** Superseded in part by DEC_091

- **Decision:** Git branches, refs, diffs and commit names appear only in a developer details panel that starts closed. The main interface keeps Saved, Undo and Apply. Opening a source file launches the editor and does not change the working tree.
- **Reason:** Stage 2 completes REQ_043 so developers can inspect version-control details without putting Git mechanics in the design workflow.
- **Alternatives:** Showing commit names on cards; a Git view as a fourth permanent column.
- **Consequences:** The panel is fetched when opened and follows the current selection. Opening a source file later moved to the enlarged preview. See DEC_091.

## DEC_043 --- Revision history is browsable from the selected node

**Date:** 31 December 2026 · **Status:** Superseded by DEC_076

- **Decision:** Chat shows the revisions of the selected variation, or of the design line when a node is selected. Each revision is named by its request. Selecting one previews that commit, and restoring it saves a new revision with that content. Discarded variations of the node stay restorable from the same list during the session.
- **Reason:** Stage 2 completes REQ_063 so the designer can jump to an earlier design without stepping through undo.
- **Alternatives:** Showing history only as undo and redo; putting revision history in the developer details panel.
- **Consequences:** Restore does not move the undo pointer. Undo after a restore returns to the design that was current before the restore. Abandoned revisions from an earlier path stay listed so they can still be restored.

## DEC_044 --- Further requests queue while the agent works

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** Chat stays usable during a run. A further request is queued with the scope it was sent with, shown in chat, and started after the current request finishes. A queued request can be removed. Stop cancels only the running request; queued requests stay paused until the designer continues them. The queue is kept if the cockpit restarts.
- **Reason:** Stage 2 completes REQ_067 so the designer can keep directing work without waiting for the current request to finish.
- **Alternatives:** Blocking chat until the run ends; starting the next queued request automatically after Stop.
- **Consequences:** Inspecting another node does not change a request already queued. After Stop or a failure, Continue starts the next queued request.

## DEC_045 --- Archived variations stay available for reference

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** A ready variation can be archived from its card or by chat. Archiving removes it from the canvas, keeps its workspace, and lists it in the node's history so it can be previewed, restored or discarded. Archived variations survive a cockpit restart. Choosing a variation still clears the other open variations by discarding them.
- **Reason:** Stage 2 adds Archived to the lifecycle in REQ_038 so a designer can keep an option without leaving it on the canvas.
- **Alternatives:** Leaving archived variations on the canvas in a muted stack; treating archive as a longer-lived discard that is cleaned up later.
- **Consequences:** Discarded variations can still be cleaned up after a restart. Archived variations remain until the designer restores or discards them. Letters of archived variations can be reused by later options.

## DEC_046 --- Chat keeps past explorations and history collapsed

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** Past explorations and History stay on the selected node in chat. Each starts as a one-line summary with a count. Opening one shows a scrolling list, including archived and discarded variations. Open lists share an area at most 16rem tall so the conversation stays visible.
- **Reason:** Those records can grow and were crowding the conversation. The designer can still open them from the node without leaving chat.
- **Alternatives:** Moving past explorations to a separate tab; leaving both lists fully open above the conversation.
- **Consequences:** Chat stays the default view of that pane. Opening a history list is one extra step.

## DEC_047 --- Previews can be rendered at chosen viewport sizes

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The enlarged preview can switch among Desktop (1280 × 800), Tablet (768 × 1024) and Mobile (390 × 844). Each capture records its viewport size, and that size is shown with the preview. Canvas cards keep the default desktop capture.
- **Reason:** Stage 3 starts REQ_018 so a developer can inspect responsive layout in the same review workflow.
- **Alternatives:** A free-form width and height; changing the canvas cards to the chosen viewport.
- **Consequences:** The enlarged live preview uses the chosen viewport size. Agent previews stay on the default desktop viewport.

## DEC_048 --- Explorations need a page, layout or component

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** An exploration belongs to a page, layout, component or element. The cockpit refuses variations of the whole application. With nothing selected, **Show 3 options** stays unavailable until a node is selected or a request is typed. A typed unscoped exploration is inferred or asked by the agent.
- **Reason:** Three alternatives of the whole application are hard to review, weakly scoped, and a poor default when the canvas has no selection.
- **Alternatives:** Allowing whole-application variations; always asking the designer to select a node before any unscoped exploration.
- **Consequences:** Direct edits of the whole application, such as adding a page, are unchanged. Unscoped typed explorations still depend on the agent inferring or asking.

## DEC_049 --- Chat carries structured exploration constraints

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** **Constraints** in chat sets layout, density, the aspects that may change, and the number of options. Those limits stay in place until the designer resets them, travel with each request, including a queued request, and are included in the design brief sent to the agent.
- **Reason:** Stage 3 starts REQ_033 so the designer can set repeatable exploration limits without rewriting them in every message.
- **Alternatives:** Asking the designer to write constraints only in chat; resetting constraints after each send.
- **Consequences:** Default constraints are omitted from the request. The Show options button follows the chosen count. Saved constraint sets for later reuse remain Stage 4.

## DEC_050 --- Explorations can target a secondary state

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** **State** in chat chooses the default state or hover, focus, active, disabled, loading, empty or error. Explorations target the default state unless another state is chosen. The chosen state stays in place until the designer sets it back to Default state, travels with each request, and is recorded on the exploration and its variations. Variation captures apply hover, focus, active and disabled. On a page, hover and active are applied to the controls and hover-styled elements outside page navigation, so a hover exploration of several elements can be reviewed in one capture. Focus uses the first control outside page navigation. Loading, empty and error mark the preview so the implementation can show that presentation. Viewport remains a separate preview control from REQ_018.
- **Reason:** Stage 3 starts REQ_034 so a developer can move from the default state to interaction states in the same workflow.
- **Alternatives:** Asking the designer to name the state only in chat; treating viewport as the State control; resetting the state after each send.
- **Consequences:** Default state is omitted from the request. Canvas cards of the design line stay on the default state. A duplicate keeps the original variation's state.

## DEC_051 --- Design-system context points at existing files

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** `get_context` includes a summary of the host project's design-system sources, computed from the design workspace on demand. The summary names the styling approach, UI libraries, and the paths of token, style, component and config files. It does not copy token values or write a duplicate summary into the project. The agent is instructed to inspect those files before changing UI.
- **Reason:** REQ_050 so the agent can find the host design system without the cockpit requiring a particular styling library.
- **Alternatives:** Copying token values into the prompt; writing a generated design-system file into the repository; a separate `get_design_system` operation.
- **Consequences:** Discovery stays in core. The Design system label from REQ_051 continues to use the same file-path heuristics. No new designer surface is required.

## DEC_052 --- Removing the cockpit leaves applied changes in place

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** `cockpit remove` deletes cockpit files, private refs, state and remaining variation workspaces. Applied changes stay on the source branch. Unapplied design-line changes block removal unless the developer applies them first or passes `--force`. The command refuses to run while the cockpit is listening.
- **Reason:** REQ_055 so a host project can be left without leftover workspaces, while integrated work that was applied is not undone.
- **Alternatives:** Applying unapplied design automatically during removal; leaving worktrees for the developer to delete by hand; a designer-facing remove control in the cockpit UI.
- **Consequences:** Removal does not modify source files. Discarding unapplied design requires an explicit `--force`.

## DEC_053 --- Pages Router is the second framework adapter

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** Stage 4 adds a Next.js Pages Router adapter beside the App Router adapter. Detection prefers the App Router when both `app/` and `pages/` exist. Pages Router previews mount under `pages/cockpit-preview`, with a revision API route. `_app` is discovered as the root layout. Core services still talk only to the adapter interface.
- **Reason:** REQ_004 so a second Next.js routing convention can use the same cockpit without putting Pages Router knowledge in core.
- **Alternatives:** Supporting Vite or Remix first; treating a hybrid App Router and Pages Router project as Pages Router; requiring the designer to name the adapter.
- **Consequences:** Next.js code stays in the framework adapters. Other frameworks remain later work.

## DEC_054 --- Claude Code and Codex as additional cockpit-driven agents

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** Stage 4 adds Claude Code and Codex adapters behind the existing agent interface. Grok Build remains the default. The cockpit selects the adapter with `--agent`, `COCKPIT_AGENT`, or `.cockpit/config.json`. Each adapter owns its availability check and credentials. Claude Code receives cockpit operations through an in-process MCP server. Codex receives them through a loopback MCP server hosted for that session.
- **Reason:** REQ_048 so more than one coding agent can be driven from cockpit chat without leaking agent-specific authentication into the request service.
- **Alternatives:** Keeping Grok Build as the only cockpit-driven agent and relying on external mode for others; exposing a designer-facing agent picker in the cockpit UI.
- **Consequences:** Agent-specific SDKs stay in their adapters. Switching agents starts a new conversation because stored session IDs belong to one adapter. Shared review remains later work.

## DEC_055 --- Chat constraint and state controls name their purpose

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The chat **Constraints** control keeps that name and adds a tooltip that lists layout, density, what may change, and the number of options. The **State** control shows **Default state** until another state is chosen, and a tooltip names the default state and secondary states.
- **Reason:** The closed controls sat beside the chat input as Constraints and Default, which did not say what they changed.
- **Alternatives:** Renaming Constraints to Limits; showing State only as a prefix on the closed control; leaving the explanation only inside the open popover and menu.
- **Consequences:** The product vocabulary stays Constraints and State. The resting state is labelled Default state, matching `CONCEPTS.md`.

## DEC_056 --- Popup triggers show a chevron

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** A labelled Menu or Popover trigger shows a chevron beside its label. The chevron turns when the popup is open. Chat **Constraints** and **State** use that pattern. An icon-only Menu trigger, such as Theme, stays without a chevron.
- **Reason:** Constraints and Default state sat beside Show 3 options as the same kind of button, so it was unclear that clicking them would open options.
- **Alternatives:** Relying on a tooltip; renaming the buttons to “Constraints…”; using a ghost style without a chevron.
- **Consequences:** Labelled popup triggers in the design system share the chevron. Show 3 options stays an action without one. The State trigger is named by its visible label, **Default state** or the chosen secondary state, so the chevron does not turn it into a square icon button.

## DEC_057 --- Constraint and state controls wait for a scope

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** With nothing selected and an empty input, **Constraints** and **State** stay unavailable, matching **Show 3 options**. A tooltip asks the designer to select a page or component first. Typing a request, or selecting a node, makes them available again.
- **Reason:** Those controls sat beside a disabled Show 3 options while the scope was the whole application, which suggested an exploration could start without a page or component.
- **Alternatives:** Leaving the controls available as session settings; disabling them only when Show 3 options is unavailable and the input is empty, which is the chosen rule; requiring a selection even after a request is typed.
- **Consequences:** Chosen constraints and state stay in place while the controls are unavailable. A typed unscoped request can still set them before send.

## DEC_058 --- Shared review is withdrawn

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** REQ_056 and REQ_057 are withdrawn. The cockpit does not share unapplied variations with reviewers who do not run it locally, and it does not record outside approvals.
- **Reason:** The product is a local tool for developers who design. The cockpit already compares, chooses and records decisions on the developer's machine. After Apply, ordinary pull-request review covers the chosen design. Sharing and approval would need hosting, accounts or a public review surface, which `MVP_SCOPE.md` lists as out of scope.
- **Alternatives:** Exporting captures and briefs as a static review package; a hosted review link; keeping the requirements for a later audience of product designers and agencies.
- **Consequences:** Stage 4 remaining work is REQ_058. Decision records stay local. Vision items for client-facing review stay long-term direction and are not planned work.

## DEC_059 --- Reusable exploration patterns are withdrawn

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** REQ_058 is withdrawn. The cockpit does not save named design briefs or constraint sets for later reuse.
- **Reason:** REQ_033 already keeps chosen constraints in place for later requests until the designer resets them. The chat message is the brief. Explorations and decision records already keep past briefs. A saved-pattern library would add naming, listing and applying without changing the core workflow.
- **Alternatives:** Saving constraint sets only; reusing a brief from decision history; keeping the current session constraints across a cockpit restart.
- **Consequences:** Stage 4 planned requirements are REQ_004 and REQ_048, both implemented. Vision items for reusable exploration patterns stay long-term direction and are not planned work. DEC_049's note that saved constraint sets remain Stage 4 is superseded.

## DEC_060 --- The library is named Designspan

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The library, npm package and command-line name are Designspan and `designspan`. The visual workspace remains the cockpit. Project files stay under `.cockpit/`, private refs stay under `refs/cockpit/`, and the agent environment variable remains `COCKPIT_AGENT`.
- **Reason:** The previous name, Architecture-Aware Design Cockpit, is too long for a library. Variations is already an npm package for Next.js UI alternatives. Designspan names seeing and choosing across the span of the app's design, and `designspan` is unused on npm.
- **Alternatives:** Variations; Cockpit; Chooseline; Lookwork.
- **Consequences:** `npx designspan` starts the cockpit. Initialisation writes a Designspan pointer in `AGENTS.md` and replaces the previous pointer on the next init. Historical decisions keep the command names they recorded.

## DEC_061 --- Designspan runs on Windows

**Date:** 31 December 2026 · **Status:** Accepted

- **Decision:** The library runs on macOS and Windows. Linux stays out of scope.
- **Reason:** The Mac-only cache path, clone command, process-group stop, browser open and file links were implementation limits, not product limits. Developers on Windows should be able to use the same cockpit workflow.
- **Alternatives:** Keep the MVP on macOS only; support Linux at the same time.
- **Consequences:** Worktrees use the Windows user cache, a full `node_modules` copy, directory junctions and process-tree stop. `REQ_002` applies on Windows as well as macOS. The first copy of a large dependency tree is slower on Windows than the macOS clone.

## DEC_062 --- The first public package is designspan 0.1.0

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The npm package is public, named `designspan`, versioned `0.1.0`, and licensed under MIT. The published files are the built CLI, the built cockpit UI, the README, the license and the logo. The package repository is `https://github.com/richjava/designspan`.
- **Reason:** `REQ_001` needs a package a developer can install or run with `npx designspan`. The earlier `0.0.0` private package could not be published.
- **Alternatives:** Keep the package private; publish under a scoped name.
- **Consequences:** `npx designspan` is the documented start command. Publishing runs typecheck, tests and the build first. Node.js 22.13 is the minimum because the default Grok Build SDK requires it.

## DEC_063 --- The Next.js app may live below the Git root

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The cockpit treats the Next.js app directory and the Git repository as separate roots. `-C` names the app. Git snapshots, worktrees and Apply use the repository root. Discovery, `.cockpit/`, previews and agent workspaces use the app directory. Several Next.js apps in one cockpit remain out of scope.
- **Reason:** Many repositories keep the Next.js app in a subdirectory. Requiring the app at the Git root blocked those projects even when there was only one app to design.
- **Alternatives:** Keep the Git-root requirement; add a separate `--app` flag beside `-C`; add full monorepo support with app selection.
- **Consequences:** Starting from the app directory still works. Starting from the repository root needs `-C` with the app path. Worktrees contain the whole repository so sibling files remain available to the app.

## DEC_064 --- Accent colour follows the logo

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The cockpit accent is the logo coral. Dark theme uses `#FF7059`. Light theme uses a darker coral, `#C24F3C`, so selection text, focus rings and control edges meet contrast. Text on the accent is white in light theme and dark in dark theme. The cockpit still follows the system theme by default.
- **Reason:** The previous blue accent did not match the logo. `#FF7059` on a white surface is below the contrast needed for text and focus indicators.
- **Alternatives:** Keep the blue accent; use `#FF7059` unchanged in both themes.
- **Consequences:** DEC_019 is superseded for the accent colour. The building animation uses the same accent tokens.

## DEC_065 --- Captures keep the page's default appearance

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** Preview capture uses the default motion preference and waits for fonts, images and entrance animations. Page and layout cards fit the whole capture inside the card. A capture-format marker in the cache key recaptures previews after this change.
- **Reason:** Forcing reduced motion hid page content in apps that start an entrance at opacity 0 and then disable the animation. Cropping a 1280 × 800 capture into a taller card cut off the sides of the page.
- **Alternatives:** Keep reduced motion and special-case hidden entrance styles; keep cropped card previews.
- **Consequences:** Captures match the default rendered page. Designers see the full page or layout in the card, including images that belong to that page. Settlement also waits briefly for client effects that start an entrance after the first paint.

## DEC_066 --- Isolated previews explain empty and hidden components

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** Discovery resolves `forwardRef` and `memo` components so UI primitives under `components/ui` can be filtered, and it omits local aliases of library components. An isolated preview that renders nothing, or only visually hidden content, is unavailable with that reason. The capture cache key includes a new marker so existing captures are retaken.
- **Reason:** Many projects define primitives with `forwardRef`, pick icons or other library components through local aliases, and include skip links or helpers that render nothing in isolation. Treating those as uncertain nodes or capture failures hides the real architecture and shows Playwright errors instead of a useful preview state.
- **Alternatives:** Keep unresolved `forwardRef` tags as uncertain; screenshot clipped hidden content; special-case individual apps.
- **Consequences:** Primitive filters apply to common component libraries. Cards say when a component has no visible isolated render. Isolated previews keep enough height for fixed content such as banners. A local runtime lookup that is not a library component remains uncertain.

## DEC_067 --- Explorations finish with a visible summary

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** When an exploration finishes, the cockpit ends the building state and writes a chat summary of which variations are ready or failed. If a worker has already saved its variation and then does not return, the cockpit stops that worker and completes the request. The canvas keeps the newest chat state if an older update arrives late.
- **Reason:** After the last option appeared, the parent card could keep shimmering and the chat could stay without a completion summary.
- **Alternatives:** Leave completion to the agent's last message; refresh the page to recover a missed update.
- **Consequences:** Designers can tell when the options are ready to compare. A hung worker cannot keep the parent card in the building state.

## DEC_068 --- Isolated component previews use the capture viewport width

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** An isolated component preview is as wide as the capture viewport. Canvas cards use the default desktop viewport of 1280 × 800. The capture is then cropped to the visible component. A component with no max width spans that desktop width. A narrower component keeps its own width.
- **Reason:** Component previews were mounted in a 720px frame, which sits below common desktop breakpoints, so child cards showed a narrower layout than the page cards beside them.
- **Alternatives:** Keep the 720px frame; keep the full desktop canvas including empty space; match the width the component occupies on its page.
- **Consequences:** Desktop layout, type and wrapping on a component card match the page. The capture cache is retaken. Tablet and mobile captures use those viewport widths.

## DEC_069 --- The favicon is the logo logogram

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The cockpit favicon is the logogram from the left of the Designspan logo, cropped and centred on a square. Light tabs use the dark bars from the light logo. Dark tabs use the light bars from the dark logo. The wordmark is omitted.
- **Reason:** The full logo is too wide to read in a browser tab. The logogram is the distinctive part of the mark.
- **Alternatives:** Use the full logo; redraw the mark; put the logogram on a filled tile.
- **Consequences:** The tab icon stays recognisable at favicon sizes. Dark browser chrome keeps the bars visible.

## DEC_070 --- A long list of other usages starts collapsed

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The chat still names how many other places use a shared component and lists those usages. If the list takes more than one line, it starts collapsed as a one-line summary. A chevron expands it so every usage can be selected. The open list scrolls if it is taller than 16rem.
- **Reason:** A widely used layout can appear in dozens of places, and the full list pushed the conversation out of the chat panel.
- **Alternatives:** Always show only a count; always show the full wrapping list; cap the list at a fixed number of usages.
- **Consequences:** The designer can still see that a change affects other places, and can open the full list when they need a particular usage.

## DEC_071 --- Design-line moves refresh only affected previews

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** When the design line moves, the cockpit recaptures only the previews a change can affect: nodes whose source changed, other usages of the same component, their parents, and pages that include a changed layout. Unrelated cards keep their captures. Apply retargets existing captures when the applied tree matches the previous design, so the canvas does not recapture. A global stylesheet or unmatched shared helper still recaptures every preview.
- **Reason:** Captures are keyed by commit, so Choose and Apply previously marked every card pending and recaptured the whole canvas, even when most of the design had not changed.
- **Alternatives:** Recapture every preview after any revision; keep captures without retargeting them to the new commit.
- **Consequences:** Choosing a variation updates the cards that show that change. Applying a design that is already on screen leaves the canvas as it is. DEC_095 also skips architecture rediscovery and harness remounting in that case.

## DEC_072 --- The outline panel is labelled Navigator

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The left sidebar header, landmark, skip link and tree name are **Navigator**. Architecture remains the name of the model and discovery.
- **Reason:** Navigator describes what the panel is for. Architecture is the product concept for the structure being shown.
- **Alternatives:** Keep the header as Architecture; use Outline as the visible label.
- **Consequences:** Keyboard and assistive-technology names match the visible header.

## DEC_073 --- Navigator and Chat collapse to a rail

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The Navigator and Chat sidebars can collapse to a narrow rail and expand again. Each header has a collapse control, and the collapsed rail keeps an expand control. Dragging, double-clicking or pressing Enter on the resize handle also collapses or restores the sidebar. Cmd/Ctrl+K expands Navigator before focusing search, and Enter expands Chat before focusing the request field. Skip links expand a collapsed sidebar before moving focus there. The collapsed layout is saved with the other panel sizes.
- **Reason:** The canvas needs room on smaller screens, and a collapsed sidebar still has to be easy to bring back.
- **Alternatives:** Hide a sidebar completely; collapse only by dragging the handle; leave the sidebars resize-only.
- **Consequences:** The designer can give the canvas the full width and restore either sidebar from the rail.

## DEC_074 --- Canvas zoom can go in to 6×

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** Canvas zoom can go from 0.1× to 6×. Fit to view still stops at 1× so the tree is shown at card size or smaller.
- **Reason:** Cards are 240px wide and show a 1280px capture, so the previous 2× limit still left the preview too small to inspect on the canvas.
- **Alternatives:** Keep the 2× limit and rely only on the enlarged preview; raise the limit without a cap.
- **Consequences:** Pinch and the zoom controls can bring a card close enough to read the capture. Enlarge, double-click and Space still open the enlarged preview.

## DEC_075 --- The source-branch action is labelled Commit

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The top-bar action that writes design-line changes to the source branch is labelled **Commit** and shows a tick. It sits after undo and redo. Navigator keeps refresh immediately left of collapse, grouped on the right of that header. Chat keeps collapse on the left of its header.
- **Reason:** The action creates a commit, and a tick matches the control developers already know from editors. The collapse controls sit on the outer edge of each sidebar header.
- **Alternatives:** Keep Apply to `branch`; put Commit on the right of the top bar; keep both collapse controls on the right of their headers.
- **Consequences:** The implementation still uses Apply for the Git operation. The main interface uses Commit.

## DEC_076 --- History follows the selected node

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** Chat History lists the revisions of the selected variation, or of the selected node including its descendants and every usage of a shared component. With nothing selected, History lists the whole design line. New design-line revisions record the node they belong to. Older revisions are matched to nodes by the files they changed. Restoring from a node copies that node's in-scope files from the chosen revision and leaves other files as they are. Restoring with nothing selected, or from a variation, still restores that whole snapshot.
- **Reason:** Chat is scoped to the selection, and a designer who selects a node expects that node's history rather than the same design-line list on every node.
- **Alternatives:** Keep showing the full design-line list whenever a node is selected; restore the whole design from a node-scoped list; keep untagged revisions on every node's History.
- **Consequences:** A parent shows its children's revisions. Started, outside changes, Commit, and unmatched older revisions appear only when nothing is selected. Shared styles and other unmapped files stay on the current design during a node restore. Undo after a scoped restore still returns the design line to the state before the restore. This supersedes DEC_043.

## DEC_077 --- Live previews go through a local proxy

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** A live preview loads through a cockpit proxy on `127.0.0.1`, not by pointing the iframe at the render workspace's Next.js port. The proxy forwards the same page or harness route, including the dev-server websocket, and removes `X-Frame-Options`, `frame-ancestors`, HSTS and `upgrade-insecure-requests` from the response. Captures still load the Next.js server directly.
- **Reason:** Many apps forbid framing and upgrade insecure requests. Chrome then shows "refused to connect" in the Live iframe even though the render server is running. The host app's own port is a different process and may not match the design-line or variation commit.
- **Alternatives:** Ask every host app to allow framing; iframe the designer's running `next dev` server; open Live in a separate window.
- **Consequences:** Live uses a second local port chosen at runtime. The host project and its security headers stay unchanged. DEC_079 still holds: Live uses the render workspace at the same commit as the capture.

## DEC_078 --- Enlarged preview stays between the sidebars

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** The enlarged preview opens over the canvas, between Navigator and Chat. A selected card shows **Enlarge**. Hovering a card shows **Enlarge** on that card only. Double-click and Space still open the preview. Choosing another node updates the open preview. Escape closes it.
- **Reason:** Double-click is easy to miss, and a window-sized dialog hid chat at the moment the designer most wants to comment on the preview.
- **Alternatives:** Keep the full-window dialog and only add a hint; open the preview on every selection; hide the canvas entirely while inspecting.
- **Consequences:** Chat and Navigator remain usable during inspection. Canvas zoom remains available after the preview is closed.

## DEC_079 --- The enlarged preview is live

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** Opening an enlarged node or variation preview shows the live preview. There is no Capture / Live switch. Canvas cards and history captures stay on still images. The live preview still loads the same page or harnessed component route, at the same commit, through the proxy in DEC_077.
- **Reason:** The canvas already shows the capture. The enlarged view is for judging the running implementation, so the extra Capture step is unnecessary.
- **Alternatives:** Keep Capture as the default and Live as a switch; show the capture until Live has loaded.
- **Consequences:** Opening the enlarged preview starts or reuses the matching render server. Closing it stops the live preview. If Live cannot start, the overlay explains the failure and offers Retry.

## DEC_080 --- Comparison stays on the canvas

**Date:** 1 January 2027 · **Status:** Accepted

- **Decision:** Variations of a node are reviewed together on the canvas. The enlarged preview steps through them with the arrow keys. The Compare overlay, multi-select for comparison, and the Shift+Enter comparison shortcut are removed. REQ_025 is withdrawn.
- **Reason:** The canvas already shows a node's variations side by side. The overlay needed a separate selection, stayed on still captures, and did not match chat scope.
- **Alternatives:** Keep the overlay and make it live; keep multi-select only for chat scope.
- **Consequences:** One card is selected at a time. Chat scope stays on that card. Comparing two cards from different parts of the tree is no longer a cockpit action.

## DEC_081 --- Design system canvas beside the app canvas

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** The cockpit gains a Design system view beside the application canvas. Nested labelled containers, Navigator and chat scope follow that view. The agent owns setup and the committed `.cockpit/design-system.json` configuration. Host code stays the source of token values and component specimens. Manual colour pickers and other token edits are deferred.
- **Reason:** Designers need to inspect and change the host design system in the same cockpit, including empty foundations they want the agent to create. A separate view keeps the architecture tree intact, and agent-owned setup matches the rest of the product.
- **Alternatives:** Put `components/ui` into the architecture tree; edit tokens with cockpit controls; copy the whole system into agent context.
- **Consequences:** App and Design system share chat. Selection ids such as `ds:foundations/color` are first-class scope. Library primitives stay off the architecture tree. Colour pickers, Figma export and architecture-tree primitives stay out of this slice.

## DEC_082 --- Focused preview refresh and Foundations stay token-scoped

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** Clicking unoccupied space selects a design-system container. Design system chat keeps Send and Stop. Foundations hold tokens. A product-behaviour request in Foundations asks whether to change tokens, the app, or both. Preview recapture uses a change register of foundation, component and helper files, follows importers, and bubbles up the tree. The hidden canvas can wait until it is shown. The top bar shows Updating previews while captures refresh.
- **Reason:** Designers need a larger hit target, quieter Design system chat, and a clear place for motion behaviour. Recapturing every preview after a local component change is slower than the work requires.
- **Alternatives:** An Apply to app button; a separate interaction playground view; recapturing every preview after any design-system change.
- **Consequences:** App and Component library share the same components on the design line. Foundation token tables update from code immediately. Captures of the other view refresh when that view is shown.

## DEC_083 --- Component library leads with used app components

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** The Component library represents reusable host definitions, starting with components the app uses. Used primitives that stay off the App tree still appear in the library. Unused library components remain and are marked Unused until the designer asks to remove them. Pages and layouts stay on the App canvas. Setup and populate start from used app components. The cockpit merges used definitions on load so an existing configuration still shows them. A later load does not put unused entries back after they have been removed from the configuration.
- **Reason:** After populate, the fixture library listed unused primitives and omitted the product components the App tree already showed. The library is useful when it matches what the app actually uses.
- **Alternatives:** Keep the library as `components/ui` only; copy the App tree onto the library, including pages and layouts.
- **Consequences:** Header, Sidebar and other used product components appear in the library. Button stays if it is in the library, marked Unused until the app uses it. After a request such as "Remove all unused components", those unused entries stay out of Navigator and the canvas, including after a refresh. App and library still share source on the design line.

## DEC_084 --- Setup populates every design-system node

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** Setup populates every node of the design system, including Foundations tokens and the full Component library. The cockpit seeds that tree, with discovered tokens and used plus unused library components, before the agent runs and writes any still-missing library entries on later loads. The agent names files, tokens and specimens, and does not leave the library for a later populate request.
- **Reason:** A finished setup that fills Foundations and leaves the library incomplete still hides the system the designer needs to inspect.
- **Alternatives:** Keep library population as a separate chat request; show used components only in the canvas without writing them into the configuration.
- **Consequences:** After setup, `.cockpit/design-system.json` lists the Foundations containers and the Component library. An older ready configuration that omitted used components is completed on the next load.

## DEC_085 --- Design system building state and Iconography nodes

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** A design-system container being edited uses the same building treatment as an App node: shimmer, glow, a Building badge, and a Working mark in Navigator. Iconography is a group with Tokens and Icons. Icons shows the actual icon images, and a size table when those icons have different sizes. Older Iconography token sets are converted on load.
- **Reason:** Designers need the same signal that work is happening on the design system as on the app. Iconography is both system values and the icons themselves.
- **Alternatives:** Keep Iconography as one token table; show icon file paths instead of images.
- **Consequences:** Chat on Motion or a library component shimmers that container. Icon files are served from the design worktree. Empty Tokens or Icons stay selectable.

## DEC_086 --- Remember the App / Design system view

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** The App / Design system view is stored with the other canvas view state and restored after a page refresh.
- **Reason:** Designers who refresh while working on the design system should stay on that view.
- **Alternatives:** Always reopen on App; store the view on the server.
- **Consequences:** A refresh keeps the last chosen canvas. App remains the default when no saved view exists.

## DEC_087 --- Navigator selection scrolls the canvas

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** Choosing a node or design-system container in Navigator selects it and scrolls the canvas so that item is in view. App already pans to an off-screen card. Design system now scrolls its nested containers the same way.
- **Reason:** The Design system canvas is a long nested page. Selecting a library component or foundation in Navigator left the canvas where it was, so the selection was easy to miss.
- **Alternatives:** Scroll only when the item is fully off-screen; always jump without animation.
- **Consequences:** Navigator, search and keyboard selection on Design system bring the matching container into view. An item already fully visible stays put. The scroll leaves 5px above the container so its selection outline is not cut off at the top of the canvas.

## DEC_088 --- History follows the selected design-system container

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** Chat History lists the revisions of the selected design-system container, including its descendants, in the same way as an App node or a Component library node. A library component shares history with architecture usages of the same definition. Restoring from a container puts that container's files back and leaves other files as they are.
- **Reason:** Chat is scoped to the selection. A designer who selects Colour or Motion expects that container's history, not the whole design line.
- **Alternatives:** Keep showing the full design-line list on Design system; restore the whole design from a container-scoped list.
- **Consequences:** Foundations and Iconography history stay on those containers. Started and unmatched older revisions appear when nothing is selected. A library history preview uses that component. A foundations revision that cannot be rendered reports that it could not be previewed.

## DEC_089 --- Library components enlarge like App nodes

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** A Component library specimen uses the same enlarged preview as an App node. The selected library card shows **Enlarge**. Hovering another library card shows **Enlarge** on that card only. Double-click and Space open it. Choosing another library component updates the overlay. Escape closes it.
- **Reason:** Library specimens are the same host components shown on App. Inspecting one closely should not require switching views or losing chat.
- **Alternatives:** Enlarge only after switching to App; a separate library overlay without live preview.
- **Consequences:** Foundations containers stay without Enlarge. Library previews open in isolated context, because they have no architecture parent. Navigator and Chat stay available while the preview is open.

## DEC_090 --- Enlarged variation preview can choose

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** An enlarged variation preview shows **Choose**. Clicking it closes the enlarged preview and then runs the same choose processing as the card.
- **Reason:** A designer inspecting a variation closely should be able to keep it without returning to the card first.
- **Alternatives:** Keep Choose only on the card; leave the enlarged preview open after choosing.
- **Consequences:** Choose is unavailable until the variation is ready. History captures stay still images without Choose. After a successful choice, the overlay is already closed and the usual notice with Undo appears.

## DEC_091 --- Icons follow the cockpit theme, and Developer details overlays the cockpit

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** Icons on the design-system canvas are drawn in the cockpit text colour so dark host icons stay visible in dark mode. Developer details opens as a resizable overlay with Logs, Changes and Branches. Changes labels Files and Diff. Branches names the source branch, the checked-out branch marked Current, and cockpit refs. Hovering an earlier log revision shows Restore. Opening a source file moves to **Source** on the enlarged preview.
- **Reason:** Host icons are often dark strokes, which disappear on a dark canvas. The previous developer panel pushed the workspace up and mixed files, diffs and branch names without labels. Source is more useful while inspecting a preview.
- **Alternatives:** Invert icons only in dark mode; keep Developer details in the document flow; keep Source in the developer panel.
- **Consequences:** Multicolour host icons render as a single-colour silhouette on the Icons node. Branches does not record recently visited branches. Restore from Logs uses the same revision restore as chat History.

## DEC_092 --- Source shows its path, and the cockpit itself does not scroll

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** The enlarged preview **Source** button has a code icon and, on hover, shows the project file path. Navigator, Chat and the canvas keep their own vertical scroll. The cockpit page itself does not scroll.
- **Reason:** The designer needs to see which file Source will open. An extra page scrollbar appears beside the pane scrollbars and moves the whole cockpit.
- **Alternatives:** Keep Source as a text-only button; leave document overflow visible.
- **Consequences:** Hovering Source names the file. Sidebars and canvas still scroll when their content is taller than the pane.

## DEC_093 --- Generated harnesses nest children, and a failed Commit can ask the agent to fix hook errors

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** A generated harness nests required `children` and prefers a literal sample for a union of literals. Specimens and harnesses written by the agent must pass the host project's lint. If a repository hook rejects Commit, the dialog lists the errors and **Fix errors** sends them to the agent on the design line. The designer commits again after reviewing the fix.
- **Reason:** Host projects lint committed preview files. Passing `children` as a prop, and showing the full husky log, blocked Commit without a next step the designer could take in the cockpit.
- **Alternatives:** Omit generated harnesses from the commit; skip the host hooks; leave the designer to copy the hook log into chat.
- **Consequences:** Existing generated harnesses are rewritten on the next preview load. Agent-written specimens stay until the agent or designer changes them. Chat remains unavailable as a hidden action when the agent is not connected. The source branch stays unchanged until a later successful Commit.

## DEC_094 --- Type-size specimens stay inside their Foundations row

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** A Foundations type specimen sits under its token name and value. A type-size specimen renders at that token's size. Its line height matches the sample, so a large size stays inside its table row.
- **Reason:** The cockpit body line height is 16px. Applying a size such as 4.5rem without changing line height painted the sample over the rows below it. A third Specimen column also clipped large samples in the canvas.
- **Alternatives:** Cap specimen size; keep the sample in a third column; show only the numeric value.
- **Consequences:** Size rows grow with the sample. Family, weight, line-height and letter-spacing specimens apply that property to the sample rather than treating every length as a font size.

## DEC_095 --- Commit leaves the canvas in place when the applied design is unchanged

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** When Commit moves the design line onto a tree that matches the design already shown, the cockpit retargets existing captures and leaves the canvas cards in place. It does not rediscover the architecture, remount preview harnesses, or treat Apply’s host write as an outside change. The canvas still refreshes when the committed tree differs, including after a hook rewrite.
- **Reason:** Rediscovering a large architecture and remounting previews after Commit made the App view refresh even though the design on screen had not changed. REQ_065 already keeps previews when the applied design matches.
- **Alternatives:** Recapture after every Commit; keep captures but still rebuild the canvas from a fresh architecture.
- **Consequences:** Commit still writes the source branch, clears pending changes, and starts undo again from the applied design. The next capture or live preview remounts harnesses for the new revision.

## DEC_096 --- Site shows the running design-line application

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** The cockpit gains a Site view beside App and Design system. The top-bar switch is **App / Design system / Site**. The header stays. Site shows the running design-line application in the canvas, starting at `/`, through the existing live preview proxy. Navigator and Chat stay. Choosing a page in Navigator opens that route. Site reloads when the design-line revision moves. The view is the current design, not a selected variation. Chat on Site keeps the request field, Send and Stop.
- **Reason:** Designspan already starts the host Next.js app on the design line for captures and enlarged live previews. The designer asked to keep the header and see that running site under it, so the implementation can be used as a site rather than only as preview cards.
- **Alternatives:** Open the design-line server in a separate browser tab; replace Navigator and Chat with a full-width site; show a selected variation as the Site.
- **Consequences:** Site shares the design-line dev server with captures. Recapture of App and Design system waits while Site is shown. Variation review stays on App.

## DEC_097 --- Site outlines the selected scope on the live page

**Date:** 2 January 2027 · **Status:** Accepted

- **Decision:** On Site, the selected architecture node is outlined on the live design-line page with a 1px accent line that does not change layout. The cockpit marks nodes while the design-line Next.js server compiles the page, and the live preview proxy injects the highlight script into the framed site. Those markers and the injected script stay out of the design-line source and the developer's working tree. The outline uses the cockpit accent colour. Selecting Header outlines that Header. The application root and a node that is not on the shown page draw no outline.
- **Reason:** The designer asked to see which scope Site is showing, for example Header, without changing the running layout or writing highlight markup into the app.
- **Alternatives:** Draw the outline in the cockpit around the iframe; save marker attributes into the design-line source; outline with a CSS border that shifts layout.
- **Consequences:** Site depends on the compile-time marks and the proxy script. The highlight overlay is redrawn when the page changes, without treating those overlay nodes as page changes. Captures still use the same design-line server. Apply and Commit do not include the markers.
