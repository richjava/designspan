# UX and Interaction: Designspan

**Document:** `UX_AND_INTERACTION.md`\
**Status:** Draft for review\
**Version:** 0.2\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `PRODUCT_PRINCIPLES.md`, `CONCEPTS.md`, `PRODUCT_REQUIREMENTS.md`

------------------------------------------------------------------------

## 1. Purpose

This document describes how the cockpit looks and behaves. It covers the full product. Interactions marked with a later stage, such as *(S2)*, follow the stages in `PRODUCT_REQUIREMENTS.md`.

The visual design of the cockpit is defined in `DESIGN_SYSTEM.md`.

The primary user is a developer who designs. They are comfortable with code, but they come to the cockpit to make design decisions quickly.

## 2. Experience goals

1. **See the app as a tree.** The structure of the application and the look of each part are visible in one place.
2. **Point and ask.** Selecting something and typing a request is the whole of the core interaction.
3. **Never manage versions.** Saving, branching and merging happen out of sight.
4. **Everything is reversible.** Undo replaces confirmation for routine actions.
5. **Stay in flow.** Work in progress never locks the cockpit.

## 3. Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│  Logo  Project  App / Design system / Site  Undo  Redo  ✓ Commit  Saved │
├────────────┬─────────────────────────────────────┬───────────────────┤
│            │                                     │                   │
│  Outline   │               Canvas                │       Chat        │
│            │        visual tree of previews      │                   │
│            │                                     │  Scope: Sidebar   │
│            │                                     │  [ Ask ... ]      │
└────────────┴─────────────────────────────────────┴───────────────────┘
```

| Area | Role |
|---|---|
| **Top bar** | Designspan logo, project name, App / Design system / Site switch, undo and redo, Commit with a tick, save status, keyboard shortcuts, developer details, and a compact theme menu. Save status reads Saving, Updating previews or Saved. The logo is omitted when the bar is too narrow. The browser tab uses the logogram from the left of the logo. |
| **Outline** | Navigator: compact navigation of the architecture on App and Site, or of the design-system containers on Design system. Refresh and collapse sit together on the right of the header, with collapse at the far right. The rail control expands it again. |
| **Canvas** | The visual tree on App, the running site on Site, or nested design-system containers on Design system. The main working area. |
| **Chat** | Conversation with the agent, scoped to the selection on the active view. The collapse control sits on the left of the header. The rail control expands it again. |

The layout is designed for desktop screens. Navigator, Canvas and Chat scroll inside their panes. The cockpit page itself does not scroll.

## 4. Starting up

*REQ_001, REQ_002, REQ_005, REQ_061*

1. The developer runs the start command in their project.
2. The cockpit opens in the browser and shows the outline as soon as discovery finds the pages.
3. Preview cards fill in progressively, starting with what is visible.
4. The design line is created from the developer's current branch, including uncommitted changes. No prompt is shown.

Reopening the cockpit returns to the same design line, canvas position, expanded branches and App / Design system / Site view.

If the project is unsupported or the agent cannot be reached, the cockpit says what is missing and how to fix it.

## 5. The canvas

### 5.1 Visual tree

*REQ_019, REQ_020*

- The tree grows from left to right: application, then pages, then their components.
- Each node is a card with its name and a preview.
- The tree opens showing pages and their first level of components. Deeper levels start collapsed.
- A control on each card expands or collapses its children and shows how many there are. Expanding a branch again restores the connector lines to its children. The control stays above those connectors.
- The layout is automatic. Cards cannot be dragged into new positions.

### 5.2 Node card

*REQ_013, REQ_014, REQ_026*

A node card shows:

- The node's name.
- Its preview, showing the whole capture inside the card. Page, layout and component cards use the same desktop viewport. A component capture is cropped to the visible component.
- An **Enlarge** control on the selected card, and on the card under the pointer.
- A count of variations, when there are any.
- A quiet indicator when the preview is partial, stale or unavailable.
- An **Uncertain** indicator when discovery could not confirm the relationship.

Route and harnessed previews carry no badge. Hovering over an indicator explains it.

### 5.3 Moving around

- Scroll or drag the background to pan.
- Pinch or use zoom controls to zoom. Zoom can go in far enough for a card to fill the canvas, so a capture can be inspected more closely. A fit control shows the whole tree.
- Selecting a card highlights it and the path back to the application.
- Arrow keys move the selection between parent, child and sibling nodes.

### 5.4 Variations on the canvas

*REQ_021, REQ_022*

Variations are stacked below their node, visually distinct from child components.

```
[ Dashboard ]──[ Sidebar ]──[ Navigation ]
                    ╎
                    ├──[ A: Compact ]
                    ├──[ B: Expanded ]
                    └──[ C: Minimal ]
```

- Each variation card shows a short letter and name, its preview and its visible state. A variation created for a secondary state shows that state.
- A duplicate is attached to the variation it was copied from.
- Clicking the variation count on a node collapses or shows its variations. New variations open the stack again.
- A collapsed node shows how many variations are inside it.
- The up and down arrow keys move through a node's variations on the way to its siblings.

### 5.5 Enlarged preview

*REQ_016, REQ_017, REQ_018, REQ_024*

**Enlarge**, double-clicking a card, or pressing Space opens a large preview over the canvas, between Navigator and Chat. Component library cards use the same enlarged preview.

- The selection and chat scope stay the same.
- Navigator and Chat stay available, so the designer can change scope or ask for a change while inspecting.
- Choosing another node in Navigator or on the canvas updates the enlarged preview.
- Arrow keys step through the variations of the same node.
- Escape returns to the canvas.
- A switch moves between isolated, parent and page context. Switching context keeps the selected scope.
- The enlarged preview is a running, interactive view of the same implementation. It uses the chosen context and shows the current design-line or variation render.
- The viewport size can be changed among Desktop, Tablet and Mobile. The size is shown with the preview.
- When a variation was created for a secondary state, the card capture uses that state, and the enlarged preview names it.
- An enlarged variation shows **Choose**. Clicking it closes the enlarged preview and chooses that variation.
- **Source** on the enlarged preview opens the selected node's source file in the editor. The button has a code icon, and hovering it shows the file path in the project.

## 5.6 Design system canvas

*REQ_070, REQ_072, REQ_074*

**App / Design system / Site** in the top bar switches the canvas and Navigator. Chat stays. The chosen view is remembered across page refreshes.

- Design system shows nested labelled containers, not a left-to-right tree. Any container is selectable, including an empty one. Clicking unoccupied space in a container selects it.
- **Foundations** and **Component library** are always present. Foundations always includes Colour, Typography, Grid and layout, Spacing, Corners, Iconography and Motion. Iconography always includes Tokens and Icons.
- Setup populates every node, including Foundations tokens and the full Component library.
- Empty containers stay visible so the designer can select them and ask the agent to create the missing system.
- Foundations use tables where they fit. Colour shows swatches. Type shows each specimen under its token name and value. A type-size specimen uses that token's size and stays inside its table row. Spacing, corners and motion show the actual values.
- Iconography › Tokens lists icon tokens. Iconography › Icons shows the actual icon images in the cockpit text colour, and a size table when those icons have different sizes.
- A container the agent is working on uses the same building treatment as an App node: shimmer, glow and a **Building** badge. Navigator marks that container Working.
- Component library renders the real host components. It leads with components the app uses. Unused library components that remain in the library are marked Unused on the canvas, in Navigator and in search. A request to remove unused components takes every unused-marked entry out of the library, including primitive pieces that only a kept parent uses, and a later load does not put them back.
- A selected library component shows **Enlarge**. Hovering another library component shows **Enlarge** on that card only. **Enlarge**, double-clicking the card, or pressing Space opens the same enlarged preview as App, with Navigator and Chat still available. Choosing another library component updates the preview. Escape closes it.
- A token or component that cannot be shown is marked unavailable or partial.
- Selecting a container sets chat scope, for example `Design system › Foundations › Motion`.
- With nothing selected on this view, the scope is the design system.
- Chat on this view keeps the request field, Send and Stop. Show 3 options, Constraints and State stay on App.

## 5.7 Site view

*REQ_076, REQ_077*

**App / Design system / Site** in the top bar includes **Site**. The header stays. Site shows the running design-line application in the canvas, starting at `/`. Navigator lists the architecture. Chat stays. The chosen view is remembered across page refreshes.

- The site is the current design, not a capture and not a selected variation.
- The designer can click through the running site. Choosing a page in Navigator opens that page's route.
- Site reloads when the design-line revision moves, so the frame matches the design on the line.
- The selected architecture node is outlined on the live page with a 1px accent line. The outline does not shift the layout. Choosing Header outlines that Header. If the selected node is not on the shown page, Site draws no outline.
- If the site cannot start, the canvas states the reason and offers Retry.
- Chat on this view keeps the request field, Send and Stop. The selected architecture node is the scope. With nothing selected, the scope is the application. Show 3 options, Constraints and State stay on App.

## 6. The outline

*REQ_023, REQ_026*

- Lists the same nodes or containers as the active canvas. On Site, Navigator lists the architecture, choosing a page opens that route, and the selected node is outlined on the live page.
- Selection is shared with the canvas in both directions. Choosing an item in Navigator selects it and scrolls the canvas to that node or container, leaving 5px above it so the selection outline stays visible.
- On Design system, search jumps to a container by name or path. Unused library components are named with Unused.
- Shows a variation count and a working indicator inside each row, aligned to the right. A collapsed node includes the variations inside it.
- Marks a node whose relationship is uncertain.
- A search field jumps to a node by name or path. Cmd/Ctrl+K focuses that field, and expands Navigator first if it is collapsed. Duplicate names are distinguished by path.
- Navigator can be collapsed and expanded from its header, from the collapsed rail, or by dragging, double-clicking or pressing Enter on its resize handle. Refresh sits immediately left of collapse, and both sit on the right of the header.

## 7. Chat

### 7.1 Scope

*REQ_028*

- The current scope is shown above the input, for example `Dashboard › Sidebar › B: Expanded`.
- Clicking a part of that path widens the scope.
- With nothing selected, the scope is the whole application on App, or the design system on Design system.
- Each message records the scope it was applied to.
- When the selected node is uncertain, the chat explains why and offers **Confirm** and **Hide**. Confirm keeps the node. Hide removes it. Both are design-line revisions and can be undone. The designer can also ask the agent to confirm, hide or reparent the node.
- Chat can be collapsed and expanded from its header, from the collapsed rail, or by dragging, double-clicking or pressing Enter on its resize handle. The collapse control sits on the left of the header. Enter focuses the request field, and expands Chat first if it is collapsed.

#### Inferring the intended scope

The selection is the starting point. The agent also reads the request to work out what the designer means. This applies when:

- The request does not seem to fit the selected item, for example "make the footer darker" while Header is selected.
- Nothing is selected and the request seems to refer to a particular node.

The agent then decides based on its confidence:

- **Confident:** it goes ahead on the node it inferred. The canvas selection moves to that node, and the reply says which node was changed. The designer can undo the change or tell the agent it chose the wrong one.
- **Not confident:** it asks before changing anything. The question offers the likely nodes as one-click choices and highlights them on the canvas.

A request that fits the selection is applied to the selection.

The designer can ask for a page or component that does not exist yet. After the agent implements it, the new node appears in the outline and on the canvas, and the selection moves to it.

### 7.2 How requests are interpreted

*REQ_029, REQ_030, REQ_064*

| Selection | Request | Result |
|---|---|---|
| Node | "Make the header shorter" | Direct edit to the current design |
| Node | "Show me three options for this" | Exploration with three variations |
| Whole application | "Show me three options for this" | The agent infers a page or component, or asks which one to explore |
| Variation | "Make the numbers bigger" | Refinement of that variation |
| Variation | "Keep this and try a darker version" | Duplicate of that variation, then a refinement of the copy |
| Either | "Undo that" | Reverts the last change in scope |
| Either | "Go with B" | Chooses variation B |
| Either | "Get rid of C" | Discards variation C |
| Either | "Archive B" | Archives variation B for later reference |
| Either | "Bring B back" | Restores archived or discarded variation B |
| Whole application or a node | "Add a billing page" | Direct edit that creates the missing page or component |

If a request is ambiguous, the agent makes a direct edit or refinement, because that is reversible. The reply states what kind of change was made.

### 7.3 Quick actions

*REQ_029, REQ_033, REQ_034*

Small actions beside the input start common requests:

- **Show 3 options** asks for alternatives, with a default of three. If the input is empty, it requests that many options for the selected page, layout or component. If the designer has typed a request, that text is the brief. With nothing selected and an empty input, the button stays unavailable and asks the designer to select a page or component first. With nothing selected and a typed request, the agent infers the node or asks. A tooltip on the button says which of those it will do. The label follows the number of options set in Constraints.
- **Constraints** opens controls for layout, density, what may change, and the number of options. The closed control shows a chevron so it reads as a popup. A tooltip names those limits. With nothing selected and an empty input, the control stays unavailable and asks the designer to select a page or component first. The chosen limits stay in place for later requests until the designer resets them, and they are included in the design brief sent to the agent.
- **State** chooses the default state or a secondary state such as hover, focus, active, disabled, loading, empty or error. The closed control shows **Default state** until another state is chosen, and a chevron so it reads as a menu. A tooltip names the choice. With nothing selected and an empty input, the control stays unavailable and asks the designer to select a page or component first. Explorations target the default state unless another state is chosen. The chosen state stays in place until the designer sets it back to Default state, and it is included in the design brief sent to the agent.

These send a request. Chat remains the main way to direct the agent. On Design system those controls stay hidden.

### 7.4 While the agent works

*REQ_027, REQ_067*

- The affected cards immediately enter the building animation described in section 8.1. On Design system, the selected container uses that same treatment.
- An exploration builds its variations in parallel.
- The chat shows short progress updates.
- When the request finishes, the building animation stops and the chat shows a brief summary of the outcome, including any variation that failed.
- The designer can select and inspect other nodes.
- Further requests can be sent while a request is running. They wait in a queue, keep the scope they were sent with, and start in order after the current request finishes.
- A queued request can be removed before it starts.
- A stop control cancels the running request and leaves the previous revision in place. Queued requests stay, and they wait until the designer continues them.
- *(S2)* When an external agent is working, the chat says so, the affected cards show the building state, and cockpit chat queues further requests until that work finishes.

### 7.5 Agent replies

*REQ_032*

Replies are brief: what changed, and anything the designer should check. Technical detail is available behind a disclosure.

## 8. Working with variations

### 8.1 Visible states

*REQ_038*

| State | Appearance |
|---|---|
| **Building** | An animated treatment on the card, described below |
| **Ready** | Normal card |
| **Chosen** | Highlighted card |
| **Failed** | Card with a short reason and a Retry action |

#### Building animation

The building state is a signature moment of the cockpit. It should feel crafted and delightful while still telling the designer that work is happening.

- A soft shimmer of light sweeps across the affected card, and a glow travels along its border.
- The connection from the parent node carries a gentle pulse towards the card.
- A new variation grows out of its node with a faint, sketch-like outline before its preview arrives.
- When the work finishes, the new preview resolves into place with a brief reveal.
- The same treatment applies to a node being edited directly.
- The animation stays subtle enough that several cards building at once do not overwhelm the canvas.
- When the system asks for reduced motion, a static highlight is used instead.

The exact visual design will be refined during prototyping.

### 8.2 Card actions

Hovering over or selecting a variation card reveals **Choose**, **Enlarge**, **Duplicate**, **Archive** and **Discard**. **Choose** is a regular button that hugs its label.

**Duplicate** creates a copy of the variation beside the original and selects the copy, ready for the next request.

**Archive** takes a ready variation off the canvas and keeps it for reference. A notice offers **Undo**.

### 8.3 Choosing

*REQ_039, REQ_040*

1. The designer clicks **Choose** on the card or in the enlarged preview. Choosing from the enlarged preview closes it first.
2. The node's card updates to the chosen design. Other usages of a shared component, parent cards, and pages that include a changed layout refresh as well. Unrelated cards keep their current previews.
3. The other variations of that node are cleared automatically.
4. A notice confirms the change and offers **Undo**, which restores the previous design and the cleared variations.

### 8.4 Discarding

*REQ_041*

Discarding removes the card at once and shows a notice with **Undo**. Discarded variations can also be restored from the node's history during the session.

### 8.5 Shared components

*REQ_009 (S2)*

When a node is a shared component, selecting it shows the other usages. The chat scope names how many other places use it and lists those usages. If that list takes more than one line, it starts collapsed as a one-line summary with a control to expand it and see every usage. Clicking a usage selects it. Visible cards of the other usages are marked on the canvas. The designer can ask to change only this usage.

### 8.6 Design-system changes

*REQ_051 (S2)*

A variation that changes shared tokens or design-system components carries a label saying so. Selecting that variation lists the files in chat, so the designer sees the design-system change before choosing it.

## 9. History and undo

*REQ_042, REQ_062, REQ_063*

- The top bar shows **Saving**, **Updating previews** or **Saved**.
- Undo and redo apply to the selected variation, or to the current design when a node is selected.
- The standard keyboard shortcuts work whenever the focus is outside a text field.
- With nothing selected, History shows the design-line revisions. A selected node or design-system container shows that item's revisions, including its descendants and every usage of a shared component. A selected variation shows that variation's revisions. Each revision is named by its request. Selecting one previews it. Restoring from a node puts that node's files back and leaves other files as they are. Restoring with nothing selected, or from a variation, restores that whole snapshot. Discarded variations of the selected node can be restored from the same list during the session. Archived variations of that node stay listed after a restart; selecting one previews it, and it can be restored or discarded. The list starts collapsed as a one-line summary with a count. Open history lists share a scrolling area so the conversation stays visible.
- Decision history for past explorations is available from the node. Each record shows the brief, the outcome, the agent report and a capture where one exists. A shared component shows the same history from any of its usages. The list starts collapsed as a one-line summary with a count. Open history lists share a scrolling area so the conversation stays visible.

## 10. Committing to the project

*REQ_065, REQ_066*

- The **Commit** action sits in the top bar after undo and redo, with a tick, and shows how many design changes are waiting.
- It is hidden or inactive when there is nothing to commit.
- Clicking it writes the design changes to the source branch as one commit and confirms the result.
- If the source branch has moved on, the cockpit reconciles automatically.
- If a conflict cannot be resolved, the cockpit explains which files are involved and offers to let the agent resolve it or to open the details.
- If the design builds on uncommitted work, the cockpit lists those files and offers to include them in the same commit.
- If a different branch is checked out, the cockpit asks which branch should receive the design.
- After applying, undo starts again from the applied design. Existing previews and canvas cards stay in place when the applied design matches what was already on the canvas.
- If a repository hook rejects the commit, nothing is applied. The dialog lists the errors. **Fix errors** sends those errors to the agent on the design line. The designer reviews the result and commits again. When chat is unavailable, the dialog still shows the errors.

## 11. Problems and interruptions

*REQ_013, REQ_037, REQ_053, REQ_066*

| Situation | Behaviour |
|---|---|
| Preview unavailable | The card says why and offers to have the agent fix the preview. A component that needs props gets a generated harness first. A component that rendered nothing, or only visually hidden content, states that reason. |
| Commit hook failed | The dialog lists the hook errors and offers **Fix errors**, which asks the agent to correct them on the design line. |
| Variation failed | The card offers Retry or Discard. Other work continues. |
| Out-of-scope changes remain | After the agent has had one chance to correct them, the card carries a label listing what else changed. |
| A variation changes the design system | The card carries a **Design system** label, and chat lists the files when that variation is selected. |
| Agent unavailable | Chat explains the problem. The canvas stays usable. |
| Code changed outside the cockpit | The architecture refreshes and affected previews update, without a manual refresh. If a node is removed, the top bar names it. |
| Repository busy with another Git operation | The cockpit explains and waits for the developer to finish it. |

Modal dialogs are reserved for situations where the cockpit cannot continue safely.

## 12. Developer details

*REQ_043*

A developer panel, closed by default, opens as a layer over the cockpit so the canvas, Navigator and Chat stay in place. Drag the top edge to make it taller or shorter.

On a wide layout it has three columns, in this order: **Logs**, **Changes** and **Branches**.

- **Logs** lists revisions. Hovering an earlier revision shows **Restore**.
- **Changes** labels the changed files and the diff separately.
- **Branches** shows the source branch, the currently checked-out branch marked **Current**, and the cockpit refs. It is not a history of recently visited branches.

The main interface keeps design language: Saved, Undo and Commit.

## 13. Language

| Use | Avoid in the main interface |
|---|---|
| Variation, option | Branch, worktree |
| Choose | Merge, select and integrate |
| Commit | Push, rebase, Apply |
| Undo, history | Revert commit |
| Saved | Already committed |

## 14. Keyboard

*REQ_060, REQ_069*

| Key | Action |
|---|---|
| Arrow keys | Move between nodes and variations |
| Space | Open or close the enlarged preview |
| ← → | Move between variations in the enlarged preview |
| Enter | Focus the chat input |
| Escape | Close the enlarged preview or leave the chat input |
| Cmd/Ctrl + Z | Undo |
| Cmd/Ctrl + Shift + Z | Redo |
| ? | Show keyboard shortcuts |
| Cmd/Ctrl + K | Search for a node |

The top-bar **Keyboard shortcuts** control and `?` open a sheet of the shortcuts that currently work. Modifier keys use the labels for the current machine. `?` typed in chat stays in the message. Cmd/Ctrl+K focuses node search, including from chat.

Skip links jump to Navigator, Canvas and Chat, and to Developer details while that panel is open. A skip link to Navigator or Chat expands that sidebar first if it is collapsed. Cards, outline rows and variation labels include path and status so they can be told apart with assistive technology.

## 15. Example session

1. The developer starts the cockpit and sees their dashboard app as a tree.
2. They select **Sidebar** and type "Give me three cleaner options."
3. Three cards appear beside Sidebar and fill in as each is ready.
4. They enlarge option B and type "Make the icons smaller." B updates in place.
5. They click **Choose** on B, and the other options are cleared.
6. They select **Header** and type "Reduce the padding." The header updates directly.
7. They click **Commit** and return to their editor.
