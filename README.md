<p align="center">
  <img src="assets/logo.png" alt="Designspan" width="480" />
</p>

# Designspan

Designspan gives Next.js developers more design control by putting the whole app on a canvas. Pages, layouts, and components appear as a tree of rendered previews. Select a card, ask your coding agent for alternatives, compare the results, and commit the design you choose.

<p align="center">
  <img src="assets/screenshot.png" alt="The Designspan cockpit showing three Statistics variations on the canvas, with the architecture outline on the left and the matching chat request on the right" width="960" />
</p>

## Install and use

Run these commands from the Next.js app, or pass the app path with `-C`.

### 1. Check the project

You need:

- macOS or Windows
- Node.js 22.13 or later, and Git
- A Next.js app with React and TypeScript, using the App Router or the Pages Router
- The app inside a Git repository with at least one commit
- A coding agent: Grok Build by default, or Claude Code or Codex

### 2. Add credentials

Every agent uses the same setup: put its API key in a `.env` or `.env.local` file in the Next.js project. Designspan also reads keys from the environment. If both files exist, `.env.local` wins.

Create `.env` or `.env.local` and add the key for the agent you will use:

| Agent | Key | Start command |
|---|---|---|
| Grok Build, the default | `CURSOR_API_KEY` | `npx designspan` |
| Claude Code | `ANTHROPIC_API_KEY` | `npx designspan --agent claude` |
| Codex | `CODEX_API_KEY` or `OPENAI_API_KEY` | `npx designspan --agent codex` |

A credentials file for the default agent looks like this:

```
CURSOR_API_KEY=your-key
```

This repository includes `.env.example` with every key. Copy it to `.env` or `.env.local` and fill in the key you need:

```bash
cp .env.example .env.local
```

On Windows:

```bash
copy .env.example .env.local
```

Claude Code can also use an existing Claude Code sign-in. Codex can also use an existing Codex sign-in. A key in `.env` or `.env.local` still works for those agents.

### 3. Start Designspan

```bash
npx designspan
```

If the Next.js app is not at the repository root, pass its path:

```bash
npx designspan -C frontend
```

To keep Designspan in the project, install it as a development dependency:

```bash
npm install -D designspan
npx designspan
```

Starting Designspan initialises it if needed, opens the cockpit in the browser, and creates a design line from your current branch, including uncommitted changes.

Use Claude Code or Codex with the matching start command from the table above. The chosen agent is stored for later starts.

If preview capture reports that the browser is missing, install Chromium:

```bash
npx playwright install chromium
```

Google Chrome also works for preview captures.

### 4. Design in the cockpit

1. Select a page or component in the outline or on the canvas.
2. Ask for a change, or use **Show 3 options** to explore alternatives.
3. Review the rendered cards. Refine a variation in chat, duplicate it, or compare several cards.
4. Choose the variation you want. The other variations of that node are cleared, and undo can restore them.
5. Commit the design to your source branch when the session is finished.

Chat can also choose, discard, archive, and undo. **Constraints** sets layout, density, what may change, and the number of options. **State** chooses the default state or a secondary state such as hover, focus, or loading.

Your working tree and branches stay unchanged while you design. Designspan works on its own design line until you commit.

### 5. Stop or remove

Stop the cockpit with Ctrl+C.

To remove Designspan from the project, stop it first, then run:

```bash
npx designspan remove
```

Committed design changes stay on the source branch. Uncommitted design-line changes must be committed first, or discarded with `npx designspan remove --force`.

## What you get

- **See the app as it is.** The canvas shows a tree of pages and components, each with a preview rendered from the real implementation. **Site** shows the running design-line application under the header, and outlines the selected page, layout or component on that live page.
- **Explore alternatives in place.** Ask for several variations of a selected page or component. Each variation is isolated, previewed, and attached to the node it changes.
- **Direct the work in chat.** The selected node is the scope. Constraints, viewport, and secondary states stay available without rewriting the same limits in every request.
- **Judge a design in context.** Open an enlarged live preview, switch between isolated, parent, and page context, inspect desktop, tablet, and mobile sizes, or open **Site** to click through the running design.
- **Keep moving.** Changes save automatically as revisions. Undo and redo cover routine work. Choosing a variation updates the design and clears the others.
- **Commit when you are ready.** Your own working tree stays untouched until Commit creates one commit on the source branch with only the design changes.
- **Keep the project's design system.** The agent inspects existing tokens, components, and conventions before changing the UI.

## Commands

| Command | Purpose |
|---|---|
| `designspan` | Start the cockpit and open the browser |
| `designspan init` | Create the project configuration |
| `designspan start --agent claude` | Start with Claude Code or Codex |
| `designspan start --no-open` | Start without opening the browser |
| `designspan remove` | Remove Designspan from the project |
| `designspan op <name>` | Call an agent operation on a running cockpit |
| `designspan mcp` | Serve the same operations over MCP |

Use `-C` to point at the Next.js app directory.

## Files Designspan adds

Initialisation writes `.cockpit/` in the host project:

- `config.json` — framework and chosen agent
- `architecture.json` — architecture metadata
- `AGENTS.md` — instructions for an agent used outside the cockpit
- `previews/` — component preview harnesses and fixtures

It also adds a short pointer to the project's `AGENTS.md`. These files stay out of the production build.

While Designspan is in use it also keeps private state in the Git directory, private `refs/cockpit/` refs, and worktrees in the user cache: `~/Library/Caches/cockpit/` on macOS, or `%LOCALAPPDATA%\cockpit\` on Windows. Preview routes are mounted only in those worktrees.

Deleting `.cockpit/` alone leaves Git state, private refs, cache worktrees, and the `AGENTS.md` pointer behind. Use `npx designspan remove` to clear all of them.

## External agents

A coding agent used outside the cockpit can work through the same operations. Start Designspan, then connect that agent to the cockpit MCP server, run `npx designspan mcp`, or call `npx designspan op`. Read `.cockpit/AGENTS.md` before changing the design in that mode.

## Limits

This release supports Next.js on macOS and Windows. The app can live in a subdirectory of the Git repository. It does not support other frameworks, several Next.js apps in one cockpit, submodules, Git LFS, or Linux. Designspan is a local tool: it listens on the local machine and does not host a shared review site.

## License

MIT. The cockpit UI includes Inter, which is licensed under the SIL Open Font License.
