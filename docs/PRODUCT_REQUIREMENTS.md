# Product Requirements: Designspan

**Document:** `PRODUCT_REQUIREMENTS.md`\
**Status:** Draft for review\
**Version:** 0.3\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `PRODUCT_PRINCIPLES.md`, `CONCEPTS.md`

------------------------------------------------------------------------

## 1. Purpose

This document specifies what the complete Designspan product must do. It covers the full product. The stage assigned to each requirement follows `ROADMAP.md`. `MVP_SCOPE.md` lists the requirements that are only partly implemented in the MVP.

Terms follow `CONCEPTS.md`. The primary audience is developers who design.

## 2. Conventions

**Priority**

- **Must:** required for the product to fulfil its purpose.
- **Should:** expected, and may be deferred with a recorded reason.
- **Could:** valuable but optional.

**Stage**

| Stage | Theme |
|---|---|
| **MVP** | Foundation: the core workflow on one supported framework |
| **S2** | Design exploration |
| **S3** | Design control |
| **S4** | Mature cockpit |

**Status:** every requirement is `PLANNED` until implementation begins. Later statuses are `IN_PROGRESS`, `IMPLEMENTED`, `DEFERRED`, `BLOCKED` and `WITHDRAWN`. A requirement is `IMPLEMENTED` only when all of its acceptance criteria pass.

Requirement IDs are permanent. A withdrawn requirement keeps its ID and is marked withdrawn.

## 3. Installation and project integration

### REQ_001 --- Install into an existing host project
**Must · MVP · PP_008, PP_013**

The package can be installed and initialised in a supported host project.

- Initialisation detects whether the project uses a supported framework and reports clearly when it does not.
- Initialisation creates the project configuration and the agent instructions.
- Existing agent instructions in the host project are preserved.
- Running initialisation again does not duplicate configuration.

### REQ_002 --- Run locally alongside the host project
**Must · MVP · PP_001**

The cockpit runs locally and can be started with a single command.

- Starting the cockpit makes it available in a local browser.
- Stopping the cockpit shuts down the processes it started.

### REQ_003 --- Leave the host project's production output unchanged
**Must · MVP · PP_001, PP_008**

Installing and using the cockpit does not alter what the host project ships, except through integrated variations.

- Preview harnesses and cockpit files are excluded from the production build.
- The host project's build and test commands still pass after initialisation.

### REQ_004 --- Support additional frameworks through adapters
**Should · S4 · PP_013**

Framework-specific behaviour is isolated behind a framework adapter.

- The MVP implements one adapter, supporting only Next.js with the App Router, React and TypeScript.
- Core variation, canvas and agent-contract logic does not depend on Next.js directly.
- Stage 4 adds a Next.js Pages Router adapter. Detection chooses the App Router adapter when `app/` or `src/app/` exists, and the Pages Router adapter when only `pages/` or `src/pages/` exists.

## 4. Architecture discovery

### REQ_005 --- Discover the application architecture
**Must · MVP · PP_003, PP_009**

The system builds an architecture model from the host project.

- Routes and pages of the supported framework are discovered automatically.
- Components used by those pages are identified with their source locations.
- Parent-child relationships are recorded.

### REQ_006 --- Represent meaningful nodes
**Must · MVP · PP_003**

The architecture model contains meaningful design boundaries.

- Nodes have a type, a stable identity, a name and a source location.
- Ordinary DOM elements are not exposed as nodes.
- Components wrapped in `forwardRef` or `memo` are discovered like other project components.
- UI library primitives, and local aliases of library components such as icon values, are left out unless metadata includes them.
- A developer or agent can hide a node or add an element node through metadata.

### REQ_007 --- Supplement discovery with metadata
**Must · MVP · PP_009**

Metadata can describe relationships and preview details that discovery cannot infer.

- Metadata survives a refresh of the architecture model.
- Metadata that refers to a missing node is reported.

### REQ_008 --- Refresh after external changes
**Must · MVP · PP_009**

The architecture model can be refreshed when code changes outside the cockpit.

- A refresh adds new nodes and flags removed nodes.
- Unchanged nodes keep their identity, so their variations remain attached.
- While the cockpit is open, outside changes are picked up without a manual refresh.

### REQ_009 --- Identify shared components
**Should · S2 · PP_003, PP_007**

The system recognises when one component definition is used in several places.

- Each usage is a separate node linked to the same definition.
- Selecting a usage shows the other usages. If that list takes more than one line, it starts collapsed and can be expanded.

### REQ_010 --- Report uncertain discovery
**Should · S2 · PP_009**

Nodes or relationships that discovery cannot confirm are marked as uncertain.

- The designer or agent can confirm or correct an uncertain relationship.

## 5. Previews

### REQ_011 --- Render previews from actual code
**Must · MVP · PP_001**

Every preview is produced by running the actual implementation it represents.

- Page previews use the application's real route where practical.
- Component previews import and render the actual component.
- A capture shows the settled page or component, including images and content that appear after entrance motion.
- An isolated component that renders nothing, or only visually hidden content, is unavailable and states that reason.
- Each preview records the implementation version it was produced from.

### REQ_012 --- Render components in isolation
**Must · MVP · PP_001, PP_007**

A selected component node can be rendered on its own.

- A preview harness supplies props, fixtures and required providers.
- The cockpit generates a harness when a component needs props and none exists.
- A generated harness nests required children and uses sample values from the component types.
- The agent can create or update a harness for a node.
- An isolated component preview uses the same viewport as a page. Canvas cards use the desktop viewport, and the capture is cropped to the visible component.

### REQ_013 --- Show preview fidelity
**Must · MVP · PP_010**

Each preview carries a fidelity level.

- The fidelity level is visible in the cockpit.
- Partial and unavailable previews state the reason.
- A component that renders nothing visible, or is visually hidden, reports that instead of a capture error.

### REQ_014 --- Keep previews current
**Must · MVP · PP_001, PP_010**

Previews reflect the implementation they represent.

- A change to an implementation marks its previews stale.
- Stale previews are refreshed automatically or on request.
- A change register records foundation, component and helper files from the revision. Component and helper changes recapture the nodes that use those files, then bubble to parents and including pages. Foundation changes recapture rendered previews that use those tokens.
- Recapture of the hidden canvas can wait until that view is shown. The top bar shows **Updating previews** while captures are being refreshed.

### REQ_015 --- Render variations independently
**Must · MVP · PP_005, PP_006**

Each variation's preview is rendered from that variation's own implementation.

- Rendering one variation does not change the current design or another variation.
- Previews of several variations can be shown together.

### REQ_016 --- Show context previews
**Must · S2 · PP_007**

A node or variation can be viewed in its parent and page context.

- Context previews use the same implementation as the isolated preview.
- Switching context keeps the selected scope.

### REQ_017 --- Inspect a live preview
**Should · S2 · PP_001**

The designer can open a running, interactive preview of a node or variation.

- The enlarged preview is that live preview.
- The live preview uses the same implementation version as the capture.
- The live preview can be shown when the host app forbids framing.

### REQ_018 --- Preview at different viewport sizes
**Should · S3 · PP_004, PP_007**

Previews can be rendered at chosen viewport sizes.

- The viewport size is recorded with the preview and shown to the designer.

## 6. Canvas and navigation

### REQ_019 --- Display the architecture as a visual tree
**Must · MVP · PP_003**

The canvas displays architecture nodes as a tree of preview cards.

- Each card shows the node's name and its preview or preview failure.
- Connections show parent-child relationships.
- The layout is generated automatically.
- The designer can pan and zoom the canvas.
- Zoom can go in close enough for a card preview to be inspected on the canvas.

### REQ_020 --- Expand and collapse branches
**Must · MVP · PP_003**

Branches of the visual tree can be expanded and collapsed.

- A collapsed node indicates that it has children.

### REQ_021 --- Show variations as branches on the canvas
**Must · MVP · PP_005**

Variations appear on the canvas branching from the node they change.

- The current design and its variations are visible together.
- Each variation card shows its name, preview and status.

### REQ_022 --- Keep refinements on the same card
**Must · MVP · PP_005, PP_014, PP_015**

Refining a variation updates its existing card on the canvas.

- A refinement does not add a new card to the canvas.
- A duplicate appears as a branch from its parent variation.

### REQ_023 --- Provide a navigation outline
**Should · MVP · PP_003**

A compact outline mirrors the visual tree.

- Selecting a node in the outline selects and reveals it on the canvas, and the reverse also holds.
- The outline shows whether a node has variations.
- A search field jumps to a node by name or path.
- Cmd/Ctrl+K focuses the search.
- The Navigator sidebar can be collapsed and expanded.

### REQ_024 --- Enlarge a preview
**Must · MVP · PP_007**

The designer can enlarge a node or variation preview for closer inspection.

- Enlarging does not change the selected scope.
- The enlarged preview leaves Navigator and Chat available.
- Component library nodes enlarge the same way as App nodes.
- An enlarged variation shows **Choose**. Choosing from that preview closes it and then chooses the variation.
- **Source** on the enlarged preview has a code icon. Hovering it shows the source file path in the project.

### REQ_025 --- Compare variations side by side
**WITHDRAWN · S2 · PP_005**

The designer can place two or more variations beside each other at the same scale.

Withdrawn because variations already appear together under their node on the canvas, and the enlarged preview steps through them. A separate comparison overlay needed its own multi-select, stayed on still captures, and sat apart from chat scope. See DEC_080.

### REQ_026 --- Show node status
**Should · MVP · PP_012**

Nodes indicate relevant status on the canvas and in the outline.

- Status covers the number of variations, work in progress, and stale or unavailable previews.

## 7. Design direction and chat

### REQ_027 --- Direct the agent through cockpit chat
**Must · MVP · PP_002**

The designer sends design instructions from a chat panel in the cockpit.

- The cockpit launches and drives a supported coding agent.
- The first supported agent is Grok Build. Stage 4 also supports Claude Code and Codex.
- The agent's progress and responses appear in the chat panel.
- The designer can stop a running request.
- The chat sidebar can be collapsed and expanded.

### REQ_028 --- Scope requests to the selection
**Must · MVP · PP_002, PP_003**

Design requests automatically include the selected node or variation.

- The chat panel shows the current scope.
- On the design system view, the selected container is the scope.
- The agent receives the scope's identity, source location and parent context.
- When a request appears to refer to a different node, or to a particular node while nothing is selected, the agent infers the intended scope.
- If confident, the agent proceeds on the inferred node and reports which node it changed. If not confident, it asks the designer first.

### REQ_029 --- Request an exploration
**Must · MVP · PP_005**

The designer can ask for several variations of a scope in one request.

- The number of variations can be specified.
- All variations in the exploration share the same baseline.
- The variations are implemented in parallel.
- An exploration is of a page, layout, component or element. The whole application is not an exploration scope.
- With nothing selected, an exploration request names or infers a node, or the designer is asked which node to explore.

### REQ_030 --- Refine a variation
**Must · MVP · PP_005, PP_015**

The designer can request changes to an existing variation.

- A refinement updates the same variation and saves a new revision.
- The designer can ask the agent to revert a refinement.
- The designer can duplicate a variation to create a separate alternative.

### REQ_031 --- Create an implementation for a missing node
**Should · S2 · PP_002**

The designer can ask the agent to create a page or component that does not yet exist.

- The new node appears in the architecture model once implemented.

### REQ_032 --- Report agent changes
**Must · MVP · PP_002, PP_014**

The agent reports the outcome of each design request.

- The report summarises what changed and any limitations or failures.
- The report is attached to the affected variation.

### REQ_033 --- Set structured exploration constraints
**Should · S3 · PP_002**

The designer can set constraints such as layout, density and the aspects that may change.

- Constraints are included in the design brief sent to the agent.
- Chosen constraints stay in place for later requests until the designer resets them.

### REQ_034 --- Explore secondary states
**Should · S3 · PP_004**

The designer can choose a secondary state as the focus of an exploration.

- Explorations target the default state unless another state is chosen.
- A variation records the state it was created for.
- The chosen state is included in the design brief sent to the agent.
- A variation created for a secondary state shows that state on its card, and its capture uses that state.

## 8. Variations

### REQ_035 --- Identify and track variations
**Must · MVP · PP_005, PP_014**

Each variation is a distinct record.

- The record holds an identity, scope, baseline, workspace reference, status, brief, revision history and parent variation where one exists.
- The record is independent of the underlying version-control mechanism.

### REQ_036 --- Isolate variations
**Must · MVP · PP_006**

A variation is implemented in an isolated workspace.

- Creating and editing a variation leaves the current design and other variations unchanged.
- The developer's own working tree and uncommitted work are left untouched while designing.

### REQ_037 --- Check the scope boundary
**Should · MVP · PP_003, PP_006**

The system checks whether a variation's changes stay within its scope.

- Changes outside the scope boundary are reported to the agent first, so it can correct them.
- The designer is told only when out-of-scope changes remain.

### REQ_038 --- Manage the variation lifecycle
**Must · MVP · PP_005, PP_012**

Variations move through defined lifecycle statuses.

- The MVP supports Building, Candidate, Failed, Preferred, Integrated, Rejected and Discarded.
- Archived is added in S2. A ready variation can be archived from its card or by asking in chat. Archiving takes it off the canvas, keeps it for reference after a restart, and lets the designer preview, restore or discard it from the node's history.
- Invalid transitions are refused.
- The interface presents these as building, ready, chosen or failed.

### REQ_039 --- Choose a variation
**Must · MVP · PP_002, PP_014, PP_015**

The designer can choose a variation in one action.

- Choosing a variation selects it and starts integration.
- A variation can be chosen from its card, from the enlarged preview, or by asking in chat.
- Only one variation of a scope is chosen at a time.
- Selection and integration are recorded separately.
- After a successful choice, the other variations of that node are cleared automatically.
- Undoing a choice restores the previous design and the cleared variations.

### REQ_040 --- Integrate the preferred variation safely
**Must · MVP · PP_006**

The preferred variation is incorporated into the current design.

- Integration applies the variation's change set onto the latest current design.
- Changes made since the baseline are preserved.
- Conflicts stop integration and are reported without altering the current design.
- After success, the variation is marked Integrated and affected previews refresh. Unrelated previews stay as they are.

### REQ_041 --- Reject and discard variations
**Must · MVP · PP_005, PP_006**

The designer can reject or discard variations.

- A variation can be discarded from its card or by asking in chat.
- Discarding removes the variation from view without a confirmation prompt.
- A discarded variation can be restored during the same session.
- Cleanup removes only that variation's workspace.
- Variations cleared by a choice follow the same restore behaviour.

### REQ_042 --- Retain decision history
**Should · S2 · PP_014**

Decision records survive the removal of variation workspaces.

- A record includes the brief, baseline, agent report, outcome and a capture where available.

### REQ_043 --- Hide version-control mechanics
**Must · MVP · PP_012**

The normal designer workflow uses design language.

- No Git commands are required to explore, select or discard.
- Technical details are available in a separate developer view.

## 9. Agent integration

### REQ_044 --- Provide a documented agent contract
**Must · MVP · PP_011**

The package exposes a documented set of agent operations.

- Operations cover reading the architecture, scope and variations, creating and updating variations, managing previews and reporting outcomes.
- Each operation defines inputs, outputs and failure behaviour.

### REQ_045 --- Supply agent instructions
**Must · MVP · PP_011**

Initialisation provides instructions that explain the cockpit workflow to a coding agent.

- Instructions cover scope, the design system, variations, previews and reporting.

### REQ_046 --- Perform version-control operations through the package
**Must · MVP · PP_006, PP_011**

The package performs variation workspace creation, integration and cleanup.

- The agent invokes these through agent operations.
- Integration requires the designer's selection.

### REQ_047 --- Support external mode
**Should · S2 · PP_011**

A coding agent used outside the cockpit can work through the same agent contract.

- An external agent can read the current scope and create variations.
- Changes made in external mode appear in the cockpit.

### REQ_048 --- Support more than one cockpit-driven agent
**Could · S4 · PP_011**

Additional coding agents can be driven through agent adapters.

- The MVP implements one agent adapter behind a defined interface.
- Stage 4 adds Claude Code and Codex adapters behind the same interface.
- The developer can select the cockpit-driven agent. Grok Build remains the default.

## 10. Design system

### REQ_049 --- Respect the host project's design system
**Must · MVP · PP_008**

The agent works within the host project's existing conventions.

- Agent instructions direct the agent to inspect existing tokens, components and styling.
- The package does not require a particular styling library.

### REQ_050 --- Surface design-system context
**Should · S3 · PP_008**

The package can summarise the host project's design-system sources for the agent.

- The summary points to existing files and does not duplicate them.

### REQ_051 --- Make design-system changes explicit
**Should · S2 · PP_008**

A variation that changes shared tokens or design-system components is identified as such.

- The designer sees that the change affects the design system before integrating it.
- The variation card carries a label, and the selected variation lists the files.

## 11. Persistence and operation

### REQ_052 --- Persist cockpit state
**Must · MVP · PP_014**

Cockpit state survives a restart.

- Variations, their statuses and their relationships are restored.
- A variation whose workspace is missing is reported.

### REQ_053 --- Recover from failures
**Must · MVP · PP_006, PP_010**

Failures in the agent, rendering or integration are contained and explained.

- A failed variation does not block other variations.
- The designer can retry or discard a failed variation.

### REQ_054 --- Protect local access
**Must · MVP · PP_006**

The cockpit and its operations are accessible only to the local user and authorised agents.

- The cockpit server listens only on the local machine.
- Requests from other websites cannot invoke cockpit operations.

### REQ_055 --- Remove the cockpit cleanly
**Could · S3 · PP_008**

The package can remove its files and remaining variation workspaces from a host project.

- Integrated changes remain in the current design.

## 12. Review and collaboration

### REQ_056 --- Share variations for review
**WITHDRAWN · S4 · PP_005**

Variations can be shared with reviewers who do not run the cockpit locally.

Withdrawn because the cockpit is a local tool for developers who design. Review of unapplied variations happens in the cockpit. After Apply, ordinary pull-request review covers the chosen design. See DEC_058.

### REQ_057 --- Support approval workflows
**WITHDRAWN · S4 · PP_014**

A reviewer can approve or reject a variation.

Withdrawn with REQ_056. Approvals from a reviewer who does not run the cockpit need the same outside-reviewer model. See DEC_058.

### REQ_058 --- Reuse exploration patterns
**WITHDRAWN · S4 · PP_002**

Design briefs and constraints can be saved and reused.

Withdrawn because REQ_033 already keeps chosen constraints for later requests, the chat message is the brief, and past briefs remain on the exploration and in decision history. A named library of saved patterns is not needed for the current workflow. See DEC_059.

## 13. Quality attributes

### REQ_059 --- Remain responsive on realistic projects
**Should · MVP · PP_003**

The canvas remains usable for a host project with dozens of nodes.

- Previews for collapsed branches are produced only when needed.
- The canvas stays interactive while previews are being produced.

### REQ_060 --- Keep the cockpit accessible
**Should · S2 · PP_012**

The cockpit can be operated with a keyboard and works with assistive technology.

- Every control is reachable by keyboard and shows a visible focus ring.
- Canvas cards, outline items and variation status have accessible names.
- Skip links reach Navigator, Canvas and Chat.
- The App / Design system / Site switch, design-system containers and Navigator work from the keyboard.

### REQ_069 --- Show keyboard shortcuts
**Should · S2 · PP_012**

The designer can see the cockpit's keyboard shortcuts from the interface.

- A named control and `?` open a sheet listing the shortcuts that currently work.
- The sheet shows Mac or Windows/Linux modifier labels for the current machine.
- `?` typed in chat stays in the message.
- Closing the sheet returns focus to where it was.

## 14. Seamless version control

### REQ_061 --- Start from the developer's current work
**Must · MVP · PP_006, PP_015**

The cockpit creates a design line from the source branch, including uncommitted changes.

- The developer is not asked to commit before starting.
- The source branch and working tree are unchanged by starting the cockpit.
- Reopening the cockpit resumes the existing design line.

### REQ_062 --- Save changes automatically
**Must · MVP · PP_014, PP_015**

Every completed agent change is saved as a revision.

- The designer never needs to save or commit manually.
- Each revision records the request that produced it.

### REQ_063 --- Undo and redo
**Must · MVP · PP_006, PP_015**

The designer can undo and redo changes to a variation or the design line.

- Undo is available from the interface and through chat.
- Undoing restores the earlier implementation and refreshes its preview.
- Chat shows revision history for the selected node or design-system container, including its descendants and shared usages, for the selected variation, or for the whole design line when nothing is selected.
- Restoring a revision from a node or design-system container puts that item's files back and leaves other files as they are. Restoring with nothing selected, or from a variation, restores that whole snapshot.

### REQ_064 --- Edit the current design directly
**Must · MVP · PP_002, PP_015**

The designer can change the current design of a node without creating a variation.

- A direct edit is saved as a revision on the design line.
- A request for alternatives creates variations instead.

### REQ_065 --- Apply the design to the source branch
**Must · MVP · PP_006, PP_015**

The developer can apply the design line to the source branch in one action. The cockpit labels that action **Commit**.

- Applying creates one commit on the source branch.
- That commit contains only the design changes. Uncommitted work that existed beforehand stays uncommitted.
- If the source branch has moved on, the system reconciles the changes automatically where it can.
- The cockpit shows when there are unapplied design changes.
- After applying, existing previews stay in place when the applied design matches what was already shown. The canvas keeps its current cards and does not rediscover the architecture in that case.
- If a repository hook rejects the commit, the cockpit shows the errors. When chat is available, it offers to have the agent fix them on the design line.

### REQ_066 --- Ask only when needed
**Must · MVP · PP_006, PP_015**

The system handles routine version-control work without input.

- Input is requested only for conflicts the system cannot resolve, a repository in the middle of another Git operation, or an ambiguous target.
- The request explains the situation in plain language and offers a clear next step.

### REQ_067 --- Keep working while changes are made
**Should · MVP · PP_015**

The designer can continue using the cockpit while the agent works.

- Other nodes can be inspected during a running request.
- Further requests can be queued.

## 15. Cockpit design system

### REQ_068 --- Build the cockpit on its own design system
**Must · MVP · PP_012**

The cockpit interface is built from a single design system defined in `DESIGN_SYSTEM.md`.

- Colours, type, spacing and motion come from tokens.
- Interactive components use UI SDK for behaviour and accessibility.
- Light and dark themes are both supported.
- The cockpit's styles are isolated from the host project.

## 16. Design system canvas

### REQ_070 --- Switch between the app and the design system
**Must · S3 · PP_001, PP_003**

The designer can switch the cockpit between the application canvas and a design system canvas.

- A top-bar **App / Design system / Site** switch changes the canvas and Navigator.
- The chosen view is restored after a page refresh.
- Chat stays, and its scope follows the selection on the active view.
- App keeps the architecture tree, variations and enlarged preview.
- Navigator on Design system lists the design-system containers and shares selection with that canvas.
- Choosing a container in Navigator scrolls the Design system canvas to that container, leaving 5px above it so the selection outline stays visible.

### REQ_071 --- Keep a design-system configuration
**Must · S3 · PP_001, PP_004**

The cockpit keeps a committed design-system configuration that points at the host implementation.

- The configuration lives in `.cockpit/design-system.json`.
- It names a versioned container tree: identity, label, kind, children, source files, token names, component paths and optional specimen or harness paths.
- After load, the cockpit fills any missing default Foundations containers: Colour, Typography, Grid and layout, Spacing, Corners, Iconography and Motion. Iconography always includes Tokens and Icons.
- A user or agent may supply or edit the file. The agent updates it when it finds more granularity.
- Token values and component previews are reread from the design-line implementation. The configuration does not become a second copy of the design.

### REQ_072 --- Show nested design-system containers
**Must · S3 · PP_001, PP_003**

The design system canvas shows nested labelled containers rather than a left-to-right architecture tree.

- **Foundations** and **Component library** always exist.
- Empty containers stay visible and selectable. Clicking unoccupied space in a container selects it.
- Foundations use tables where they fit, with token names and current values. Colour shows swatches. Type, spacing, corners and motion show the actual values. A type specimen sits under its token name and value, uses that token's size, and stays inside its table row.
- Iconography shows Tokens and Icons. Icons renders the actual icon images. When those icons have different sizes, Icons also shows a size table.
- A design-system container being edited uses the same building treatment as an App node: shimmer, glow and a Building badge. Navigator marks that container Working.
- Component library renders the real host components through preview harnesses.
- A selected library component shows **Enlarge**. Hovering another library component shows **Enlarge** on that card only. The enlarged preview matches App: live view, viewport size, Navigator and Chat stay available, choosing another library component updates it, and Escape closes it.
- The library leads with components the app uses, one entry per definition. Used `components/ui` primitives stay in the library even when the App tree hides them. Unused library components that remain in the configuration are marked Unused. A request to remove unused library components removes every unused-marked entry, including primitive pieces that only a kept parent uses, and a later load does not put them back. Pages and layouts stay off the library.
- If a token or component cannot be shown, it is marked unavailable or partial.
- Cockpit chrome uses the cockpit design system. Host tokens never style the cockpit.

### REQ_073 --- Set up and refresh the design system
**Must · S3 · PP_004, PP_015**

The cockpit discovers the host design system when configuration is missing, then rereads values from code.

- On first start, if the configuration is missing and chat is available, the agent inspects the host design system, writes the configuration and writes any specimens needed to show it. Setup populates every node, including Foundations tokens and the full Component library.
- The cockpit seeds that configuration with default Foundations containers, discovered token names, and the Component library before or while setup runs.
- If the agent is unavailable, the cockpit writes the default Foundations skeleton with discovered tokens and the full Component library, including components the app uses and unused entries found under `components/ui` and `design-system`.
- Setup and a library populate request start from components the app uses, keep unused library components, and write specimens for those definitions. Those specimens pass the host project's lint. Setup does not leave the Component library for a later request.
- A later load writes any still-missing used library components into the configuration. It does not restore unused library components that were removed from the configuration.
- Later loads reread token values and component previews from code. A full agent pass does not run on every page load.
- Discovery runs again when design-system files change or the designer asks to refresh the system.

### REQ_074 --- Scope chat to a design-system container
**Must · S3 · PP_002, PP_003**

A selected design-system container is a valid chat scope.

- Selection ids are stable, such as `ds:foundations/color` and `ds:library/button`.
- The chat scope label reads like `Design system › Foundations › Motion`.
- Direct edits stay on the design line and can be undone. Design-system file changes keep the Design system label from REQ_051.
- History follows the selected design-system container, including its descendants, in the same way as an App node or a Component library node.
- Foundations work defaults to a direct edit. On Design system, chat keeps the request field, Send and Stop. Show 3 options, Constraints and State stay on the App view.

### REQ_075 --- Direct the agent on the design system
**Must · S3 · PP_002, PP_004**

The agent works inside the selected design-system container and may create what an empty container needs.

- The agent reads the design-system configuration and the files it names.
- The agent stays inside the selected container unless the request clearly belongs elsewhere.
- Empty Foundations containers are valid scope. The agent may create the tokens and specimens the request needs. Iconography › Tokens and Iconography › Icons are valid scope.
- Foundations hold system values. Product components and interaction playgrounds stay on the App canvas or in the Component library.
- When the request is setup or a design-system refresh, the agent populates every node: Foundations source files and tokens, and the full Component library with specimens. The library starts from components the app uses, including used primitives, and keeps unused library components.
- If a Foundations request asks for product behaviour, the agent asks whether to change the tokens, the app component, or both.
- Supporting specimen interfaces are allowed for showing token values and must use the host app’s current design.
- The agent asks before changing product UI the designer did not request.
- `get_context` returns the selected container and a configuration summary, still pointing at source files rather than copying the whole system into the prompt.

## 17. Site view

### REQ_076 --- Show the running site
**Must · S3 · PP_001, PP_007**

The designer can open a Site view that shows the running design-line application under the cockpit header.

- A top-bar **App / Design system / Site** switch includes **Site**.
- The header stays. Site shows the live site in the canvas.
- The site is the current design on the design line, starting at `/`.
- The cockpit serves that site through the local live preview proxy, so it can load when the app forbids framing.
- Site reloads when the design-line revision moves.
- Choosing a page in Navigator opens that page's route on Site.
- Chat stays. On Site, chat keeps the request field, Send and Stop. Show 3 options, Constraints and State stay on App.
- The chosen view is restored after a page refresh.
- Site shows the current design. A selected variation stays on App.

### REQ_077 --- Outline the selected Site scope
**Must · S3 · PP_001, PP_007**

On Site, the selected architecture node is outlined on the live design-line page.

- The outline is a 1px accent line around the selected page, layout or component.
- The outline does not change the page layout.
- The outline is drawn on the live Site. It is not saved to the design-line source or the developer's working tree.
- Choosing Header in Navigator outlines that Header on the page Site is showing.
- If the selected node is not on the shown page, Site shows no outline until that node is on the page.

## 18. MVP baseline

The following requirements are assigned to the MVP:

REQ_001, REQ_002, REQ_003, REQ_005, REQ_006, REQ_007, REQ_008, REQ_011, REQ_012, REQ_013, REQ_014, REQ_015, REQ_019, REQ_020, REQ_021, REQ_022, REQ_023, REQ_024, REQ_026, REQ_027, REQ_028, REQ_029, REQ_030, REQ_032, REQ_035, REQ_036, REQ_037, REQ_038, REQ_039, REQ_040, REQ_041, REQ_043, REQ_044, REQ_045, REQ_046, REQ_049, REQ_052, REQ_053, REQ_054, REQ_059, REQ_061, REQ_062, REQ_063, REQ_064, REQ_065, REQ_066, REQ_067, REQ_068.

The MVP must also leave room for REQ_004, REQ_016, REQ_047 and REQ_048. REQ_070 to REQ_075 are the design system canvas beside the application canvas. REQ_076 and REQ_077 are the current work past that loop: a Site view of the running design-line application, with the selected scope outlined on that site. Manual token editing, a colour picker and Figma export stay later.

## 19. Resolved questions

1. **Audience:** developers who design.
2. **First cockpit-driven agent:** Grok Build.
3. **Uncommitted changes:** included in the design line without asking the developer to commit (REQ_061).
4. **Integration target:** chosen variations go onto the design line, which the developer applies to the source branch (REQ_040, REQ_065).
5. **Refinement:** updates the same variation and saves a revision (REQ_030).
