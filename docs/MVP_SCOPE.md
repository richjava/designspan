# MVP Scope: Designspan

**Document:** `MVP_SCOPE.md`\
**Status:** Draft for review\
**Version:** 0.1\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `PRODUCT_REQUIREMENTS.md`, `ROADMAP.md`, `UX_AND_INTERACTION.md`, `TECHNICAL_ARCHITECTURE.md`

------------------------------------------------------------------------

## 1. Purpose

The MVP tests one question:

> Can a developer select part of a real application, ask an agent for alternatives, review them as rendered code and choose one, all from the cockpit?

## 2. Supported environment

- A Next.js project using the App Router, React and TypeScript. Stage 4 also supports the Pages Router.
- The Next.js app is in a Git repository with at least one commit. It may live at the repository root or in a subdirectory. Pass the app path with `-C` when starting from another directory.
- macOS or Windows, with Node.js and Git installed.
- Grok Build as the default coding agent, using the developer's API key. Stage 4 also supports Claude Code and Codex.

## 3. Included

### 3.1 Setup
REQ_001, REQ_002, REQ_003, REQ_052, REQ_054

Install and start with one command, resume previous work, and keep cockpit files out of the production build.

### 3.2 Architecture
REQ_005, REQ_006, REQ_007, REQ_008

Discover routes, layouts and project components, and allow metadata to adjust the tree.

### 3.3 Previews
REQ_011, REQ_012, REQ_013, REQ_014, REQ_015, REQ_059

Render pages through their routes and components through harnesses, and cache the captures.

### 3.4 Canvas
REQ_019, REQ_020, REQ_021, REQ_022, REQ_023, REQ_024, REQ_026

A left-to-right visual tree with variations attached to their node, an outline, enlarged previews and the building animation.

### 3.5 Chat
REQ_027, REQ_028, REQ_029, REQ_030, REQ_032, REQ_064, REQ_067

Scoped chat with scope inference, direct edits, explorations, refinements, duplicates, and choosing or discarding by chat.

### 3.6 Variations and version control
REQ_035 to REQ_041, REQ_043, REQ_046, REQ_061, REQ_062, REQ_063, REQ_065, REQ_066

The design line, isolated variations, automatic revisions, undo and redo, choosing, discarding and applying.

### 3.7 Agent and reliability
REQ_044, REQ_045, REQ_049, REQ_053

The agent contract, agent instructions and contained failures.

### 3.8 Design system
REQ_068

Tokens, the primitives the MVP screens need, the cockpit components and the gallery.

## 4. Limited in the MVP

These requirements are included with a reduced implementation. The remainder is completed in Stage 2.

| Requirement | MVP behaviour | Completed later |
|---|---|---|
| REQ_008 | External changes are picked up when the cockpit starts and on a manual refresh | Completed in Stage 2 as live watching while the cockpit is open |
| REQ_012 | Harnesses are written by the agent on request | Completed in Stage 2 as automatic generation of harnesses |
| REQ_023 | Outline with selection sync | Completed in Stage 2 as node search |
| REQ_029 | Variations are implemented one after another | Completed in Stage 2 as parallel implementation |
| REQ_037 | Out-of-scope files are listed on the card | Completed in Stage 2 as an agent correction loop |
| REQ_043 | Git is hidden from the main interface | Completed in Stage 2 as a developer details panel |
| REQ_044 | Operations as in-process tools for the cockpit-driven agent | Completed in Stage 2 as MCP and command-line equivalents |
| REQ_063 | Undo and redo | Completed in Stage 2 as browsable revision history |
| REQ_067 | The canvas stays usable during a run | Completed in Stage 2 as queued requests |
| REQ_038 | Building, Candidate, Failed, Preferred, Integrated, Rejected and Discarded | Completed in Stage 2 as archived variations |

## 5. Current work past the MVP loop

The MVP loop and the design system canvas are in place. The next work is a Site view beside App and Design system: REQ_076 and REQ_077. The header stays. Site shows the running design-line site under that header, starting at `/`, through the same live preview proxy used by an enlarged page. The site is the current design, not a selected variation. Navigator lists the architecture, and choosing a page opens that route. The selected node is outlined on the live page with a 1px accent line that does not shift the layout. Chat stays, with the request field, Send and Stop. The chosen view is restored after a refresh. Showing a variation as the Site, viewport sizes on Site, and hiding Navigator and Chat stay out of this slice. A colour picker, other manual token edits, Figma export, and putting `components/ui` primitives on the architecture tree stay out as well.

## 6. Deferred, not abandoned

| Capability | Stage | What the MVP must preserve |
|---|---|---|
| Decision history (REQ_042) | S2 | Requests and outcomes are stored |
| External agent mode (REQ_047) | S2 | Operations are independent of the Grok Build adapter |
| Viewport sizes and secondary states (REQ_018, REQ_034) | S3 | Captures record viewport, and variations record a state |
| Exploration constraints (REQ_033) | S3 | Requests have a constraints field |
| More frameworks (REQ_004) | S4 | Next.js code stays in the framework adapter. Stage 4 adds the Pages Router |
| More agents (REQ_048) | S4 | Agents are reached through the agent adapter. Stage 4 adds Claude Code and Codex |

## 7. Out of scope

- Frameworks other than Next.js, and running several Next.js apps in one cockpit.
- Submodules and Git LFS.
- Linux support.
- Hosting, accounts and collaboration.
- Manual visual editing.

## 8. Build order

1. **Foundation:** repository setup, sample Next.js app, CLI and server.
2. **Architecture and previews:** discovery, design-line worktree, page and component captures.
3. **Design system:** tokens, primitives and the gallery.
4. **Canvas:** visual tree, outline and enlarged preview.
5. **Version control:** revisions, undo, variations, choosing and applying.
6. **Agent:** Grok Build adapter, agent operations and chat.
7. **Polish:** building animation, failure states and keyboard controls.

## 9. Success criteria

The MVP is successful when, on a real Next.js project the developer did not build for this test:

1. The cockpit starts and shows a recognisable tree of pages and components.
2. The developer can ask for three variations of a component and see all three rendered.
3. A refinement updates the same variation, and undo restores the previous version.
4. Choosing a variation updates the design and clears the others.
5. Applying creates one commit on the source branch with only the design changes.
6. The whole session needs no Git commands from the developer.
7. The host project's build still passes.

## 10. Assumptions being tested

- Developers want to compare several implementations before choosing.
- A visual tree of previews is a useful way to navigate an app.
- The agent can reliably make scoped design changes.
- Preview rendering is fast enough to keep the developer in flow.
