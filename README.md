# Designspan

Designspan is an NPM library which gives Next.js developers more design control by putting the whole app on a canvas. Pages, layouts, and components appear as a tree of rendered previews, so you can see the structure and the look of each part in one place. Select a card, ask your coding agent for alternatives, and the variations branch from that node beside the current design. You can enlarge a preview, inspect it in parent or page context, compare options side by side, refine the one you prefer, and choose it without managing Git. Designspan keeps your current work protected while you explore, then applies the chosen design to your branch as one commit.

## What you get

- **See the app as it is.** The canvas shows a tree of pages and components, each with a preview rendered from the real implementation.
- **Explore alternatives in place.** Ask for several variations of a selected page or component. Each variation is isolated, previewed, and attached to the node it changes.
- **Direct the work in chat.** The selected node is the scope. Constraints, viewport, and secondary states stay available without rewriting the same limits in every request.
- **Judge a design in context.** Open an enlarged preview, switch between isolated, parent, and page context, compare cards side by side, and inspect desktop, tablet, and mobile sizes.
- **Keep moving.** Changes save automatically as revisions. Undo and redo cover routine work. Choosing a variation updates the design and clears the others.
- **Apply when you are ready.** Your own working tree stays untouched until Apply creates one commit on the source branch with only the design changes.
- **Keep the project's design system.** The agent inspects existing tokens, components, and conventions before changing the UI.

## Requirements

- macOS or Windows
- Node.js 22.13 or later, and Git
- A Next.js project with React and TypeScript, using the App Router or the Pages Router
- The Next.js app at the root of a Git repository with at least one commit
- A coding agent: Grok Build by default, or Claude Code or Codex
- Playwright Chromium, or Google Chrome, for preview captures

If Chromium is missing, install it with `npx playwright install chromium`.

## Start

In the Next.js project:

```bash
npx designspan
```

You can also install the package as a development dependency:

```bash
npm install -D designspan
npx designspan
```

Starting Designspan initialises it if needed, opens the cockpit in the browser, and creates a design line from your current branch, including uncommitted changes.

Grok Build is the default agent. Put a Grok Build API key in `CURSOR_API_KEY`, or in a `.env` file in the host project or the directory where Designspan starts.

To use another agent:

```bash
npx designspan --agent claude
npx designspan --agent codex
```

Claude Code uses `ANTHROPIC_API_KEY` or an existing Claude Code sign-in. Codex uses `CODEX_API_KEY`, `OPENAI_API_KEY`, or an existing Codex sign-in. The chosen agent is stored for later starts.

## Workflow

1. Select a page or component in the outline or on the canvas.
2. Ask for a change, or use **Show 3 options** to explore alternatives.
3. Review the rendered cards. Refine a variation in chat, duplicate it, or compare several cards.
4. Choose the variation you want. The other variations of that node are cleared, and undo can restore them.
5. Apply the design to your source branch when the session is finished.

Chat can also choose, discard, archive, and undo. **Constraints** sets layout, density, what may change, and the number of options. **State** chooses the default state or a secondary state such as hover, focus, or loading.

Your working tree and branches stay unchanged while you design. Designspan works on its own design line until you apply.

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

Use `-C` to point at a project directory.

## Files Designspan adds

Initialisation writes `.cockpit/` in the host project:

- `config.json` — framework and chosen agent
- `architecture.json` — architecture metadata
- `AGENTS.md` — instructions for an agent used outside the cockpit
- `previews/` — component preview harnesses and fixtures

It also adds a short pointer to the project's `AGENTS.md`. These files stay out of the production build.

While Designspan is in use it also keeps private state in the Git directory, private `refs/cockpit/` refs, and worktrees in the user cache: `~/Library/Caches/cockpit/` on macOS, or `%LOCALAPPDATA%\cockpit\` on Windows. Preview routes are mounted only in those worktrees.

## Remove

Stop Designspan, then run `npx designspan remove`. Applied design changes stay on the source branch. Unapplied design-line changes must be applied first, or discarded with `npx designspan remove --force`.

Deleting `.cockpit/` alone leaves Git state, private refs, cache worktrees, and the `AGENTS.md` pointer behind.

## External agents

A coding agent used outside the cockpit can work through the same operations. Start Designspan, then connect that agent to the cockpit MCP server, run `npx designspan mcp`, or call `npx designspan op`. Read `.cockpit/AGENTS.md` before changing the design in that mode.

## Limits

This release supports Next.js on macOS and Windows. It does not support other frameworks, monorepos, submodules, Git LFS, or Linux. Designspan is a local tool: it listens on the local machine and does not host a shared review site.

## License

MIT. The cockpit UI includes Inter, which is licensed under the SIL Open Font License.
