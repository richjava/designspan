# Technical Architecture: Designspan

**Document:** `TECHNICAL_ARCHITECTURE.md`\
**Status:** Draft for review\
**Version:** 0.3\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `PRODUCT_PRINCIPLES.md`, `CONCEPTS.md`, `PRODUCT_REQUIREMENTS.md`, `UX_AND_INTERACTION.md`

------------------------------------------------------------------------

## 1. Purpose

This document describes how the system is built. It sets the boundaries between components and the main technical choices. `AGENT_INTEGRATION.md` and `VARIATIONS_AND_GIT.md` will specify those two areas in full.

The package and command-line name is `designspan`. The visual workspace remains the cockpit. Project files stay under `.cockpit/`.

## 2. Sources of truth

| Concern | Authority |
|---|---|
| Implementation | The host project's source code, held in Git |
| Architecture model | Derived from source code, plus a small amount of metadata |
| Variations, revisions and history | Cockpit state, pointing at Git commits |
| Previews | A cache of images rendered from a specific commit |

Cockpit state never contains a second copy of the implementation.

## 3. System overview

```
 Browser
 ┌──────────────────────┐
 │      Cockpit UI      │
 └──────────┬───────────┘
            │ HTTP + event stream
 ┌──────────▼───────────────────────────────────────────────┐
 │                    Cockpit server                        │
 │  Core services                                           │
 │   Architecture · Variations · Requests · Previews · State│
 │        │              │               │                  │
 │  Framework       Workspace        Agent adapter          │
 │  adapter         manager          (selected agent)       │
 └────────┼──────────────┼───────────────┼──────────────────┘
          │              │               │
   Next.js dev      Git worktrees    Local agent ──► tools
   servers and      and refs         edits a         agent
   capture                           workspace       operations
```

Everything runs on the developer's machine. The cockpit server is a single Node.js process that owns all state changes. `src/core/cockpit.ts` connects the services, reloads the architecture and previews whenever the design line moves, and publishes the new state to the UI.

## 4. Packaging and command line

*REQ_001, REQ_002, REQ_003, REQ_055*

- The product ships as one npm package written in TypeScript. The published package is `designspan`. The package repository is `https://github.com/richjava/designspan`.
- The cockpit UI is prebuilt and served by the cockpit server, so the host project does not compile it. The built UI includes a favicon made from the logo logogram.
- The published tarball contains the built CLI, the built UI, the README, the license and the logo.
- `designspan init` detects the framework and creates the project configuration.
- `designspan` starts the server and opens the browser. If the project has not been initialised, it initialises it first.
- `-C` names the Next.js app directory. The cockpit finds the Git repository that contains that app. Git worktrees cover the whole repository. Next.js, `.cockpit/` and architecture discovery stay in the app directory.
- If the current directory is not a Next.js app, the command explains that and asks for `-C`. When a Next.js app is found in a subdirectory, the message includes that path.
- `designspan op` calls an agent operation on the running cockpit. `designspan mcp` serves the same operations over MCP on stdin and stdout.
- `designspan remove` deletes cockpit files, private refs, state and remaining variation workspaces. Applied design changes stay on the source branch. Unapplied design-line changes must be applied first, or discarded with `--force`. The cockpit must be stopped first.
- The package can be installed as a dev dependency or run without installing.

### 4.1 Files in the host project

| Location | Contents | Committed |
|---|---|---|
| `.cockpit/config.json` | Project configuration | Yes |
| `.cockpit/architecture.json` | Architecture metadata | Yes |
| `.cockpit/design-system.json` | Design-system container tree, source files and library components | Yes |
| `.cockpit/previews/` | Preview harnesses and fixtures | Yes |
| `.cockpit/AGENTS.md` | Agent instructions for external mode | Yes |
| Git directory, `cockpit/` | Cockpit state and capture cache | No |
| User cache directory | Worktrees | No |

Nothing in `.cockpit/` is imported by the host application, so it stays out of the production build.

`designspan remove` deletes `.cockpit/`, the Designspan pointer in `AGENTS.md`, Git state under the Git directory, `refs/cockpit/`, and the worktrees in the user cache.

## 5. Core services

### 5.1 Architecture service

*REQ_005 to REQ_010*

Builds and refreshes the architecture model.

1. The framework adapter lists routes and layouts.
2. Static analysis of the TypeScript source follows the components each route renders, including components loaded with `next/dynamic` or `React.lazy`, identifier aliases such as `const Slot = Promo`, and components defined with `React.forwardRef` or `React.memo`. A local alias whose type is a host component is followed to that component.
3. Filtering keeps meaningful components. By default these are exported components defined in the host project. UI library primitives under `components/ui`, providers, non-visual helpers and small internal helper components are left out unless metadata includes them. A local alias whose type is a component from a library is omitted rather than marked uncertain.
4. A local PascalCase JSX tag that cannot be resolved to a component, or a route file that cannot be read, is added as an uncertain node. Metadata can confirm that node, hide it, or reparent it. Confirming or correcting it writes a design-line revision.
5. Metadata also adds, hides or renames nodes.
6. The result is compared with the previous model so that existing nodes keep their identity.

A node's identity is derived from its position in the tree and the component definition it refers to. If a component is renamed or moved, the service tries to match it to the earlier node and otherwise reports the old node as removed.

Each usage of a component is a separate node. Nodes that refer to the same component definition are usages of a shared component. Selecting one usage lists the others and marks any of those cards that are visible. A list that would take more than one line in chat starts collapsed.

An uncertain node has no confirmed component definition, so its preview is unavailable until a later discovery or a harness can resolve it.

The service refreshes when the design line changes. A page or component the agent creates appears in the model on that refresh, once the new route exists or the new component is used from a parent. While the cockpit is open it watches the host project's working tree and source branch, brings outside changes into the design line, and refreshes the architecture and previews. The host write from Apply is not treated as an outside change when the committed tree matches the design already shown. A refresh that drops a node records that removal in the architecture warnings.

### 5.2 Variation service

*REQ_035 to REQ_042, REQ_061 to REQ_065*

Owns the design line, variations, revisions and their lifecycle. It is the only component that changes them.

- Each revision points to a Git commit.
- Undo and redo move a pointer through the revision list and restore that commit's contents.
- The history list names each revision by its request. With a node selected, the list is limited to that node, its descendants and shared usages. With nothing selected, it shows the design line. Selecting a revision previews that commit. Restoring from a node copies that node's in-scope files onto the current design. Restoring with nothing selected, or from a variation, creates a new revision with the whole snapshot.
- Choosing a variation integrates its change set into the design line as one transaction, together with clearing the other variations, so a single undo reverses both.
- Archiving a ready variation removes it from the canvas and keeps its workspace for later preview or restore. Archived variations survive a restart.
- An edit is opened on a target, either the design line or a variation, and then finished or abandoned.
- When an exploration is finished, a decision record keeps the brief, baseline, agent reports, outcome and captures. The record remains after variation workspaces are cleaned up, and it is removed if the choice is undone. The record is stored against the explored node; the cockpit shows it on that node and on every other usage of the same shared component.

### 5.3 Request service

*REQ_027 to REQ_034, REQ_050, REQ_064, REQ_067*

Turns chat messages into agent work.

- Holds the conversation. Further requests are queued until the current one finishes.
- Attaches the current scope, any exploration constraints and the chosen state to each request, including a queued request.
- Summarises the host project's design-system sources from the design workspace for `get_context`. The summary lists existing file paths and does not copy token values or write a second copy of those files.
- Resolves a design-system container as a request scope, including empty containers. `get_context` then returns that container and a configuration summary that still points at source files.
- On first start, if `.cockpit/design-system.json` is missing and chat is available, seeds Foundations tokens and the full Component library, then runs a setup discovery request that populates every node. If the agent is unavailable, writes the default Foundations skeleton with discovered tokens and the full library. Later loads reread token values and specimens from the design-line implementation, write any missing used library components into the configuration, and mark unused library entries that remain. Unused entries removed from the configuration stay out.
- After a stop or a failure, queued requests stay paused until the designer continues them.
- Tracks which cards are building.
- On completion, asks the variation service to save the result as a revision and the preview service to refresh.
- On cancellation or failure, discards the unfinished edits.

### 5.4 Preview service

*REQ_011 to REQ_018, REQ_059*

Produces and caches previews. See section 8.

### 5.5 State store

*REQ_052*

Cockpit state is kept in an embedded SQLite database inside the repository's Git directory. The schema is versioned and migrated on start. Captures are stored as image files beside it.

## 6. Data model

| Entity | Main fields |
|---|---|
| **Node** | id, type, name, parent id, component definition, source location, preview strategy |
| **Design line** | source branch, base commit, snapshot commit, current revision |
| **Exploration** | id, scope, brief, baseline commit, state, created at |
| **Variation** | id, exploration id, scope, letter, name, brief, baseline commit, parent variation id, status, failure reason, agent report, out-of-scope files, design-system files, current revision, state |
| **Revision** | id, owner (design line or variation), commit, previous revision, request id, summary, status changes it caused, whether it is an undo boundary |
| **Decision** | variation id, action, commit, created at |
| **Design system configuration** | version, setup state, container tree with ids, labels, kinds, children, source files, token names, component paths and optional specimen paths |
| **Decision record** | exploration, scope, brief, baseline, outcome, chosen variation, and each variation's report and capture |
| **Request** | id, message, requested scope, resolved scope, kind, count, constraints, state, status, agent report |
| **Capture** | node or variation, commit, context, viewport, state, fidelity, image path |

The core model has no dependency on Git branch names. Commits are referenced through the workspace manager.

## 7. Workspaces and version control

*REQ_036, REQ_040, REQ_046, REQ_061 to REQ_066*

The workspace manager wraps the Git command line.

- The design line and each active variation are Git commits held under a private ref namespace, so they do not clutter the developer's branch list.
- Edits happen in Git worktrees kept outside the host project's working tree.
- When the cockpit starts, it records the developer's uncommitted changes as a snapshot commit without touching their index or files. The design line begins from that snapshot.
- Applying to the source branch creates one commit on that branch containing only the changes made after the snapshot. The developer's pre-existing uncommitted changes stay uncommitted.
- While the cockpit is open, it watches the source branch and working tree and brings later outside changes into the design line. A conflict is reported and both sides are left intact.
- The agent edits files. The workspace manager creates commits, integrates and cleans up.

`VARIATIONS_AND_GIT.md` defines the exact Git operations.

### 7.1 Dependencies in worktrees

Worktrees do not include `node_modules` or ignored environment files. The workspace manager provides them:

- Ignored environment files needed to run the app are linked into each worktree, from the app directory and from the Git root. On Windows a file symlink is used when the system allows it, and a copy otherwise.
- Render workspaces get a clone of the host's `node_modules` when the lockfile is unchanged, and a separate install otherwise. Dependencies may live in the app directory or at the Git root. macOS uses a copy-on-write clone. Windows uses a full copy, because a typical NTFS volume has no equivalent clone.
- Edit workspaces link to the host's `node_modules` for type checking. On Windows that link is a directory junction, which does not need extra privileges.
- Worktrees live in the user cache: `~/Library/Caches/cockpit/` on macOS, or `%LOCALAPPDATA%\cockpit\` on Windows. `COCKPIT_CACHE_DIR` overrides that location.

## 8. Rendering and previews

### 8.1 Render pool

Running a Next.js dev server for every variation would be slow and use a lot of memory. The preview service therefore uses a small pool of render workspaces.

- One dev server stays on the design line.
- One or more additional render workspaces are reused. To render a variation, the service checks that variation's commit out into a free render workspace and lets the dev server reload.
- After switching commits, the service waits until the rendered page carries a marker for the expected commit, because the first response can still show the previous one.
- Render workspaces are never used to create commits, since the dev server may write files of its own.
- Render jobs are queued, with visible cards first.
- Captures are cached by commit, node, context, viewport and state, so an unchanged preview is never rendered twice. Design-line cards stay on the default state. A variation capture uses the state recorded on that variation.
- When the design line moves, the previous capture stays visible while the new one renders.
- After a design-line change, a change register records foundation, component and helper files. Affected previews recapture: the nodes whose source changed, importers of those files, other usages of the same component, their parents, and pages that include a changed layout. Unrelated cards keep their captures. A foundation stylesheet recaptures rendered previews that use those tokens. Recapture of the hidden canvas waits until that view is shown.
- If Apply moves the design line onto a commit whose tree matches the previous design, existing captures are retargeted to the new commit and nothing is recaptured. The architecture is not rediscovered, preview harnesses are not remounted, and the host write from Apply is not treated as an outside change.

### 8.2 Page previews

Pages are loaded through their real route on the dev server. Dynamic routes need sample parameters, which come from metadata or are supplied by the agent.

### 8.3 Component previews

The framework adapter mounts a preview route inside the render workspace only. That route loads the harness for a node from `.cockpit/previews/`.

- The mounted route is excluded from commits and never appears in the developer's working tree.
- The route renders inside the app's root layout, and the preview hides the surrounding layout chrome.
- The isolated preview is as wide as the capture viewport, so a component uses the same breakpoint as a page. Canvas cards use the default desktop viewport.
- A harness imports the real component and supplies props and providers.
- A shared wrapper harness can supply app-wide providers and global styles.
- If no harness exists and the component needs props, the cockpit generates one from the component's TypeScript types, with sample values for required props. Required children are nested between the opening and closing tags. A generated harness is rewritten when the types change. A harness written by the agent or the designer is left unchanged.
- If no harness exists, the service tries to render the component with no props. If that fails, the preview is marked unavailable and the agent can be asked to write a harness.
- If the isolated component renders nothing, the preview is unavailable with that reason. If it renders only visually hidden content, the preview is unavailable as visually hidden.
- Harnesses written by the agent are saved on the design line, so every variation of a node is rendered with the same harness. Generated harnesses live in the render workspace and are not a design revision.
- A harness is `.cockpit/previews/<ComponentName>.tsx`, or `<source-file-slug>-<ComponentName>.tsx` when two components share a name, and its default export is rendered.
- Sample parameters for dynamic routes are listed under `routeParams` in `.cockpit/architecture.json`.

Using the host's own Next.js dev server keeps server components, styling and build configuration working as they do in the app.

### 8.4 Capture

A headless browser, Playwright with Chromium or an installed Google Chrome, loads the preview at the chosen viewport, waits for it to settle and takes a screenshot. Settlement uses the default motion preference, then waits for fonts, images, busy indicators, client entrance effects and entrance animations so the capture matches the rendered page. Component previews fill the capture viewport, then are cropped to the visible component. A component with no max width therefore spans the desktop width. A narrower component keeps its own width. The preview root is given the viewport height so fixed or otherwise out-of-flow content can be captured. Content that is clipped, fully transparent or otherwise visually hidden is not treated as a capture. The default viewport is 1280 × 800. Tablet is 768 × 1024 and Mobile is 390 × 844. For hover, focus, active and disabled, the capture applies that interaction before the screenshot. On a page, hover and active are applied to the controls and hover-styled elements outside page navigation. Focus uses the first control outside page navigation. For loading, empty and error, the capture marks the page with that state so the rendered implementation can show it. Canvas cards fit the whole capture inside the card. A change to capture settlement or measurement recaptures cached previews.

The service records errors from the page and uses them to set fidelity. An unexpected capture failure is retried once.

### 8.5 Context and live previews

*REQ_076, REQ_077*

- A context preview renders the parent or page at the same commit as the isolated preview.
- Captures stay keyed by commit, rendered node, context and viewport. A page-context capture reuses the page's isolated capture when that is the same render.
- Canvas cards keep the isolated capture at the default viewport. The enlarged preview loads a live preview for the chosen context and viewport.
- A live preview embeds the render workspace's dev server in the cockpit. The live URL is the same page or harnessed component route used for the capture, at the same commit. The cockpit serves that page through a local preview proxy so the iframe can load even when the app forbids framing or upgrades HTTP to HTTPS. The live frame uses the chosen viewport. While a variation is live, that render workspace stays on the variation's commit.
- The Site view embeds that same design-line server through the live preview proxy, starting at `/`. It always shows the design-line current design. The frame reloads when the design-line revision moves. `POST /api/site/live` starts the server if needed and returns the proxy URL.
- On Site, the selected architecture node is outlined on the live page. The Next.js adapter marks page, layout and component usages while the design-line server compiles, without writing those marks into the design-line source. The live preview proxy injects a highlight script into HTML responses. The cockpit posts the selected node id and the computed accent colour into the frame. The script draws a 1px outline around the marked region and does not change layout. It redraws when the page changes, and it ignores the overlay nodes it adds so drawing the outline does not loop. Marker files, the compile wrapper and the injected script stay out of commits.

## 9. Framework adapter

*REQ_004*

The framework adapter is the only code that knows about Next.js. It provides:

- Detection of a supported project.
- Discovery of routes and layouts.
- Starting and stopping a dev server for a workspace.
- Preparing that workspace so Site can mark architecture nodes while Next.js compiles, without changing the committed source.
- Mounting the preview route.
- The URL for a page or component preview.
- Files generated by the dev server that must be kept out of commits.

The cockpit selects an adapter by detection. The App Router adapter is used when `app/` or `src/app/` exists. The Pages Router adapter is used when the project has `pages/` or `src/pages/` and no App Router folder. Both adapters start the host Next.js dev server. The App Router adapter mounts previews under `app/cockpit-preview`. The Pages Router adapter mounts component previews under `pages/cockpit-preview` and a revision endpoint under `pages/api/cockpit-preview`. `_app` is the Pages Router layout. A project that contains both routers is treated as an App Router project.

## 10. Agent integration

*REQ_027, REQ_044 to REQ_048*

### 10.1 Agent contract

Agent operations are defined once in the core and exposed in three ways:

- In-process tools for the cockpit-driven agent.
- An MCP server hosted by the cockpit server for external agents.
- Command-line equivalents for agents that do not use MCP.

### 10.2 Agent adapter

The agent adapter lets the request service drive a coding agent. It reports whether it can start, starts or resumes a session, sends a request, streams progress, cancels a run and reports the outcome.

The cockpit selects Grok Build, Claude Code or Codex. Grok Build is the default. `designspan start --agent`, `COCKPIT_AGENT`, and `.cockpit/config.json` choose the adapter. Agent-specific code stays in that adapter.

### 10.3 Grok Build adapter

The first adapter uses the Grok Build TypeScript SDK, `@cursor/sdk`.

- The agent runs locally on the developer's machine.
- Its working directory is the folder that holds the cockpit's worktrees, so one conversation can work on the design line and on variations.
- Cockpit operations are passed to the agent as in-process custom tools when the session is created or resumed.
- The agent ID is stored so the conversation can be resumed.
- The developer supplies a Grok Build API key. The key is read from `CURSOR_API_KEY` or a `.env.local` or `.env` file and is never written into the project. `.env.local` wins when both files are present. `.env.example` lists this key with the keys for Claude Code and Codex.

### 10.3.1 Claude Code adapter

The Claude Code adapter uses `@anthropic-ai/claude-agent-sdk`. Cockpit operations are supplied as an in-process MCP server. The adapter uses `ANTHROPIC_API_KEY` from the environment or a `.env.local` or `.env` file, or an existing Claude Code sign-in.

### 10.3.2 Codex adapter

The Codex adapter uses `@openai/codex-sdk`. Each session hosts a loopback MCP server for the cockpit operations, because Codex reaches tools through MCP. The adapter uses `CODEX_API_KEY` or `OPENAI_API_KEY` from the environment or a `.env.local` or `.env` file, or an existing Codex sign-in.

### 10.4 How a request runs

1. The designer sends a message. The request service starts it with the selected scope.
2. The agent receives the message and the scope.
3. The agent calls an operation to open the target it intends to change. The cockpit prepares that workspace and returns its path.
4. The agent edits files in that workspace and reports the outcome.
5. The cockpit checks what changed, saves a revision and refreshes the architecture and previews. A newly created page or component appears as a node after that refresh, and the cockpit selects it.

Because the target is opened during the run, the agent can infer a different scope without a separate planning round trip.

### 10.5 Explorations

For an exploration, the cockpit creates the variation records and their cards immediately. The exploration belongs to a page, layout, component or element; the whole application is refused. In cockpit-driven mode the coordinating agent creates the exploration, then a worker agent implements each variation in parallel. External agents still implement the variations themselves. When the request finishes, the cockpit clears the building state and reports which variations are ready or failed.

If an edit leaves files outside the scope, the cockpit gives the agent one correction pass before the designer is shown what remains.

## 11. Cockpit UI

*REQ_019 to REQ_026, REQ_060, REQ_069, REQ_070, REQ_072, REQ_076, REQ_077*

- A React single-page application.
- The interface is built on the design system in `DESIGN_SYSTEM.md`, using UI SDK and Tailwind CSS.
- The cockpit is operable by keyboard and exposes landmarks, accessible names and live chat updates for assistive technology.
- The top bar and `?` open a dialog that lists the current keyboard shortcuts, using the modifier labels of the current machine.
- A developer details panel, closed by default, overlays the cockpit and shows logs, labelled file changes and diffs, branch names and cockpit refs. It can be resized from the top edge. Opening a source file from the enlarged preview launches the editor without changing the working tree.
- The outline search field jumps to a node by name or path. Cmd/Ctrl+K focuses it, expanding Navigator first if that sidebar is collapsed.
- Navigator and Chat are resizable sidebars that can collapse to a narrow rail. The saved layout, including a collapsed sidebar, is restored on the next visit.
- The top-bar Commit action writes the design line to the source branch. The Git operation remains Apply.
- When code changes outside the cockpit, the architecture and previews refresh from the event stream.
- The canvas uses React Flow for panning, zooming and custom node cards, with a tree layout algorithm computing positions. Zoom ranges from 0.1 to 6. Fit to view stays at most at 1.
- A separate design-system canvas shows nested containers, foundation tables and library specimens. Iconography holds Tokens and Icons; icon files are served from the design worktree so the canvas can show the actual images. The library leads with used app components and marks unused entries that remain in the configuration. Unused entries removed from the configuration stay out on later loads. A design-system container being edited uses the same building treatment as an App node. Library specimens enlarge through the same preview overlay as App nodes. An enlarged variation shows Choose, which closes the overlay and then chooses that variation. The enlarged preview also has Source, with a code icon and a hover path, which opens the selected node's source file. The cockpit page does not scroll; Navigator, Canvas and Chat scroll inside their panes. Icons on the design-system canvas are drawn in the cockpit text colour. Developer details overlays the cockpit as a resizable panel. The application canvas keeps tree layout, variation cards and keyboard neighbours.
- The top-bar App / Design system / Site switch changes the canvas, Navigator and chat scope. On Site, the canvas is the running design-line application, and the selected node is outlined on that page. The chosen view is stored with the other canvas view state and restored on the next load. Selection ids for containers use the `ds:` prefix. History follows the selected design-system container, including its descendants, and restoring from that container puts its files back.
- The UI reads state from the server and receives updates over a server-sent event stream.
- The server is authoritative. The UI shows that an action is in progress and updates from the server's reply, reporting any failure in a notice.

## 12. Server interface

The cockpit server exposes:

- A JSON API for the UI. Design actions are sent to `/api/design/<action>`: `undo`, `redo`, `choose`, `discard`, `restore`, `duplicate`, `retry`, `apply`, `details`, `open-source`, `history`, `preview-revision` and `restore-revision`. Chat requests are sent to `/api/chat`. A running request is stopped with `/api/chat/stop`. Queued requests can be removed with `/api/chat/unqueue` and continued with `/api/chat/continue`.
- An event stream for state changes, preview updates and chat progress.
- Image endpoints for captures and host icon files.
- The MCP endpoint for agents, and `/api/ops` for the command-line equivalents.
- `/api/selection` so an external agent can read the current scope.
- `/api/view` records the App, Site or Design system canvas. `/api/site/live` returns the live Site URL.

## 13. Security

*REQ_054*

- The server binds to `127.0.0.1` only.
- Every request needs a session token generated at start-up.
- The server checks the `Host` and `Origin` headers to block requests from other websites.
- The MCP endpoint uses its own token.
- Render dev servers and the live preview proxy also bind to the local machine. The live preview proxy removes framing and HTTPS-upgrade headers from the render server response so the cockpit can embed the page. For Site, it also injects the highlight script that outlines the selected node.
- Secrets are kept out of `.cockpit/`, logs and cockpit state.

## 14. Failure handling

*REQ_053*

- State changes that touch both Git and the state store are ordered so that an interrupted operation can be detected and repaired on the next start.
- Child processes are tracked and stopped when the cockpit exits. Worktrees are reused on the next start.
- A failed render or agent run affects only its own card.

## 15. Technical risks to test early

These should be proven with small experiments before the main build. Results are recorded in `VALIDATION.md`.

| Risk | What to test |
|---|---|
| Shared dependencies in worktrees | Whether a Next.js dev server runs in a worktree that shares the host's `node_modules` |
| Reusing a render workspace | How quickly a dev server reloads after switching to another variation's commit |
| Mounted preview route | Whether a preview route can be added to a worktree without changing committed files |
| Agent working across worktrees | Whether one Grok Build agent reliably edits only the workspace it opened |
| Component discovery | Whether static analysis produces a useful tree on a real project |
| Applying onto uncommitted work | Whether design changes can be applied cleanly when the developer has uncommitted edits |

## 16. Technology choices

| Area | Choice |
|---|---|
| Language and runtime | TypeScript on Node.js |
| Server | Node.js built-in HTTP |
| UI | React, built with Vite |
| Design system | UI SDK and Tailwind CSS |
| Canvas | React Flow with a tree layout |
| Source analysis | TypeScript 6 compiler API, bundled with the cockpit |
| Capture | Playwright |
| State | SQLite |
| Version control | Git command line |
| Agent | Grok Build SDK, Claude Agent SDK, Codex SDK |
| Agent operations | In-process tools, MCP and the command line |

## 17. Repository layout

```
cockpit/
├── docs/
├── src/
│   ├── cli/
│   ├── server/
│   ├── core/
│   │   ├── cockpit.ts
│   │   ├── design-system.ts
│   │   ├── architecture/
│   │   ├── variations/
│   │   ├── requests/
│   │   ├── previews/
│   │   └── state/
│   ├── git/
│   ├── frameworks/
│   │   ├── nextjs/
│   │   └── nextjs-pages/
│   ├── agents/
│   │   ├── contract/
│   │   ├── grok-build/
│   │   ├── claude/
│   │   └── codex/
│   └── ui/
│       └── design-system/
└── fixtures/
    ├── nextjs-app/
    └── nextjs-pages-app/
```

Sample Next.js App Router and Pages Router apps in `fixtures/` are used for development and tests.
