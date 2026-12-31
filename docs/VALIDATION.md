# Technical Validation: Designspan

**Document:** `VALIDATION.md`\
**Status:** Complete\
**Version:** 0.2\
**Date:** 30 December 2026\
**Related documents:** `TECHNICAL_ARCHITECTURE.md`, `ROADMAP.md`

------------------------------------------------------------------------

## 1. Summary

All six risks in `TECHNICAL_ARCHITECTURE.md` section 15 have been tested.

| Risk | Result |
|---|---|
| Dependencies in worktrees | Works with a copy-on-write clone of `node_modules` |
| Reusing a render workspace | Works, with a freshness check |
| Mounted preview route | Works |
| Grok Build across worktrees | Works |
| Component discovery | Works, with filtering needed |
| Applying onto uncommitted work | Works |

The experiments are in `experiments/` and use the sample app in `fixtures/nextjs-app/`.

## 2. Dependencies in worktrees

`experiments/01-deps.mjs`, `01b-deps.mjs`

| Approach | Result |
|---|---|
| Symlink `node_modules`, Turbopack | Fails. Turbopack does not resolve files outside the project root |
| Symlink `node_modules`, webpack | Works |
| Symlink with `turbopack.root` widened | Works, but requires changing the Next config |
| `node_modules` in a parent folder | Fails |
| Copy-on-write clone (`cp -cR`) | Works with no config changes |

Cloning took about 2 seconds for the 380 MB sample app and about 14 seconds for a 1.1 GB real project.

**Decision:** Use a copy-on-write clone on macOS. On Windows, copy `node_modules` into the render workspace, because a typical NTFS volume has no APFS-style clone. Only render workspaces need dependencies. Edit workspaces can share them through a symlink on macOS, or a directory junction on Windows, for type checking.

## 3. Reusing a render workspace

`experiments/02-switch.mjs`

Switching a running dev server to another commit showed the new design in 150 to 200 ms on the sample app, including when a new component file was added.

The first request after switching returned the previous design every time.

**Decision:** The render service must confirm that the page reflects the expected commit before capturing. A marker identifying the commit is included in the rendered output, and capture waits until it matches.

A test on a copy of a larger real project could not complete because its root layout needs a database.

## 4. Mounted preview route

`experiments/03-preview.mjs`

A preview route added only inside the worktree rendered a presentational component, an async server component and a client component that depends on a provider. The route was excluded from Git, and the host project's production build succeeded with the harnesses present.

Findings:

- The preview route renders inside the app's root layout. This supplies providers and global styles, but also the app's surrounding layout. The preview must hide that layout chrome.
- Because the preview sits inside the root layout, a root layout that needs a database or authentication also affects component previews.
- Middleware or proxy rules could redirect the preview route. This has not been tested.
- Harness files in `.cockpit/` are included in the host's TypeScript project, so a broken harness could fail the host build.

## 5. Files written by Next.js

Next.js 16.5 writes an `AGENTS.md` file when `next dev` starts. Setting `agentRules: false` and `experimental.agentUpgrade: false` prevents this.

**Decision:** Render workspaces are never used to create commits. Edits happen in separate edit workspaces where no dev server runs.

## 6. Grok Build across worktrees

`experiments/04-agent.mjs`

One local agent, working from the folder that holds the workspaces, was asked to change two variations in turn. Each time it called the cockpit's `open_workspace` tool and edited only the workspace it was given. The design workspace and the host project were untouched. Both requests together took about 40 seconds.

This was a small, clearly instructed test. The guardrails in `AGENT_INTEGRATION.md` section 7 remain necessary. The experiment reads `CURSOR_API_KEY` from `.env`.

The SDK offers in-process custom tools for local agents. These suit cockpit-driven mode better than a separate MCP server.

## 7. Component discovery

`experiments/05-discovery.mjs`

Static analysis produced the expected tree for the sample app and for two real projects. On the larger project it found 75 routes and 533 nodes in under 0.1 seconds after loading the project.

Findings:

- Components loaded with `next/dynamic` or `React.lazy` need explicit handling.
- Non-visual components such as analytics, providers and SEO helpers appear in the tree and should be filtered.
- Small helper components defined inside a file should be folded into their parent.
- Shared components are repeated on many pages.

TypeScript 7 has a different compiler API from TypeScript 5 and 6. The cockpit should bundle its own TypeScript 6 for analysis.

## 8. Applying onto uncommitted work

`experiments/06-apply.mjs`

Using a temporary index and `git merge-tree`, Apply committed only the design changes and preserved staged, unstaged and untracked work. Changes on separate lines of the same file were merged. Overlapping changes were detected as a conflict, and a source branch that had moved on was handled.
