# Variations and Git: Designspan

**Document:** `VARIATIONS_AND_GIT.md`\
**Status:** Draft for review\
**Version:** 0.1\
**Date:** 30 December 2026\
**Related documents:** `CONCEPTS.md`, `PRODUCT_REQUIREMENTS.md`, `UX_AND_INTERACTION.md`, `TECHNICAL_ARCHITECTURE.md`, `AGENT_INTEGRATION.md`

------------------------------------------------------------------------

## 1. Purpose

This document specifies how the design line, variations and revisions are stored in Git, and how each user action changes them.

## 2. Rules

1. The developer's working tree, index and branches are changed only by **Apply**.
2. Every saved state is a Git commit referenced by the cockpit.
3. The cockpit performs all Git operations. The agent only edits files.
4. An operation either completes fully or leaves the previous state in place.
5. Cockpit commits are private and are never pushed.

## 3. Storage

### 3.1 Refs

Cockpit commits are held under `refs/cockpit/`, which Git does not show in the normal branch list or push by default.

| Ref | Points to |
|---|---|
| `refs/cockpit/<line>/base` | The source branch commit the design line started from |
| `refs/cockpit/<line>/snapshot` | The snapshot of the developer's working tree |
| `refs/cockpit/<line>/design` | The current revision of the design line |
| `refs/cockpit/<line>/variations/<id>` | The current revision of a variation |
| `refs/cockpit/<line>/revisions/<id>` | Each retained revision, so undo history is not garbage-collected |
| `refs/cockpit/<line>/recovery` | The developer's working tree before the most recent Apply |

### 3.2 Worktrees

Worktrees live in the user cache directory under a folder for this repository. Each worktree is a checkout of the whole Git repository. Previews and agent edits use the Next.js app directory inside that checkout.

| Worktree | Purpose |
|---|---|
| `design` | Serves previews of the design line |
| `edit-<n>` | Where the agent edits a target |
| `render-<n>` | Reused to render variations |
| `apply` | Temporary worktree where the Apply commit is prepared |

Worktrees use a detached `HEAD`. The cockpit moves them between commits. Commits are created only from edit worktrees, because a running dev server can write its own files into a render worktree.

### 3.3 Cockpit commits

- Commits are created with a fixed cockpit author and a message taken from the request.
- Repository hooks are skipped for private cockpit commits, because they are internal save points. Hooks run normally for the commit created by Apply.
- Files the cockpit mounts into a worktree, such as the preview route, `node_modules` and environment files, are excluded from every commit.

## 4. Starting the design line

*REQ_061*

1. Check that the repository is usable. If a merge, rebase, cherry-pick or bisect is in progress, or `HEAD` is detached, stop and explain.
2. Record the source branch and its commit as **base**.
3. Build a **snapshot** of the working tree using a temporary index file, so the developer's index is untouched. The snapshot includes staged, unstaged and untracked files that are not ignored.
4. If the snapshot matches base, the design line starts at base. Otherwise the snapshot is committed with base as its parent, and the design line starts there.
5. Create the `design` worktree.

On later starts, the cockpit resumes the existing design line for that source branch.

## 5. Revisions

*REQ_062, REQ_063*

A revision is a commit whose parent is the previous revision of the same owner.

### 5.1 Saving an edit

1. The cockpit opens an edit worktree at the owner's current revision.
2. The agent changes files.
3. The cockpit stages the changes, excluding mounted files, and creates a commit.
4. The new commit becomes the owner's current revision.

If nothing changed, no revision is created. If the run fails or is cancelled, the edit worktree is reset and the owner is unchanged.

### 5.2 Undo and redo

The cockpit keeps an ordered list of revisions for each owner and a pointer to the current one.

- Undo moves the pointer back. Redo moves it forward.
- A new edit after an undo starts a new path. The abandoned revisions are kept until cleanup.
- Restoring an older revision from history creates a new revision with that content. The history list shows those revisions by their request, and selecting one previews it. With a node or design-system container selected, restore copies that item's in-scope files from the chosen revision and leaves other files as they are. With nothing selected, or with a variation selected, restore uses the whole snapshot.
- The starting revision, a revision that brings in outside changes and the revision created by Apply are boundaries. Undo stops at them.

### 5.3 Concurrency

Only one edit runs on a given owner at a time. Other requests for that owner wait in the queue.

## 6. Variations

### 6.1 Creating an exploration

*REQ_029, REQ_034, REQ_035, REQ_036*

- The baseline is the design line's current revision.
- Each variation starts at that baseline with status Building.
- Variations share no writable files.
- An exploration belongs to a page, layout, component or element. The cockpit refuses an exploration of the whole application.
- An exploration targets the default state unless another state is chosen. Each variation records the state it was created for. A duplicate keeps that state.
- In cockpit-driven mode the variations are implemented in parallel, each in its own edit workspace.

### 6.2 Refining and duplicating

*REQ_030*

- A refinement saves a new revision on the same variation.
- A duplicate is a new variation whose baseline is the original's baseline and whose first revision has the content of the original's current revision. It records the original as its parent variation.

### 6.3 Scope check

*REQ_037*

The scope boundary is the node's source file and the files of its descendants. After an edit, the cockpit lists changed files outside that boundary.

- Files outside the boundary are reported to the agent after each finished edit, which can move or undo them. A later `finish_edit` reports what is still outside the boundary.
- In cockpit-driven mode the cockpit asks for that one correction if files remain after the edit.
- The designer is told only when out-of-scope changes remain after that correction. Any that remain are shown on the card.
- Changes to shared tokens or global styles are always flagged.

### 6.3.1 Design-system changes

*REQ_051 (S2)*

A variation that changes shared tokens, global styles or design-system components is identified as such. The cockpit stores those files with the variation and updates the list after each revision, undo and redo.

- Shared tokens and global styles include files such as `globals.css`, `theme` or `tokens` styles and modules, and Tailwind or PostCSS config.
- Design-system components include files under `components/ui` and `design-system`.
- The variation card carries a **Design system** label before the designer chooses it.
- Changing a shared application component that is in scope, such as a header used on several pages, is not by itself a design-system change.

### 6.4 Lifecycle

*REQ_038*

| From | To |
|---|---|
| Building | Candidate, Failed |
| Failed | Building, Discarded |
| Candidate | Building, Preferred, Rejected, Discarded, Archived |
| Preferred | Integrated, Candidate |
| Rejected | Candidate, Discarded |
| Archived | Candidate, Discarded |
| Integrated | Candidate (by undo) |
| Discarded | Candidate (by restore), or Failed if it had failed |

## 7. Choosing a variation

*REQ_039, REQ_040*

1. Mark the variation Preferred.
2. Compute the change set from the variation's baseline to its current revision.
3. Apply that change set to the design line's current revision with a three-way merge, using the baseline as the common ancestor.
4. If the merge is clean, save the result as a new design-line revision and mark the variation Integrated.
5. Mark the node's other open variations Discarded. Variations that are still building are left alone.
6. Record all of this as one undoable action.

If the merge conflicts, the variation returns to Candidate and the design line is unchanged. The agent may be asked to rebase the variation onto the latest design line.

Undoing a choice restores the previous design-line revision and returns the chosen and cleared variations to their earlier statuses.

## 8. Discarding, archiving and cleanup

*REQ_038, REQ_041, REQ_042*

- Discarding changes only the status. The variation's refs remain.
- Archiving a ready variation takes it off the canvas and keeps its refs, so it can still be previewed and restored after a restart. An archived variation can later be discarded.
- Discarded and integrated variations are cleaned up when the cockpit next starts, once no undo or redo can bring them back. Archived variations are not cleaned up.
- Cleanup removes the refs and any worktree. The decision record keeps the brief, baseline, agent reports, outcome and a capture where one is available.

## 9. Applying to the source branch

*REQ_065, REQ_066*

Apply creates one commit on the source branch containing the design changes.

The design changes are the difference between the **snapshot** and the design line's current revision.

### 9.1 Steps

1. Confirm the repository is usable and the source branch is still checked out.
2. Take a fresh snapshot of the developer's current working tree and keep it as a recovery point.
3. Compute the new commit tree by merging the design changes onto the source branch's current commit.
4. Compute the new working tree and index by merging the design changes onto the developer's current working tree and index.
5. If every merge is clean, write the commit, move the source branch, and update the index and working tree.
6. Re-base the design line on the new source commit and a new snapshot.
7. If the applied tree matches the design already shown, keep the canvas cards and existing previews. Rediscover and recapture when the committed tree differs.

The commit uses the developer's Git identity and a message summarising the design changes. It is prepared in a temporary worktree using the repository's hooks, so they run before the source branch is touched. Changes a hook makes to the commit are carried into the working tree and index. If a hook fails, nothing is applied and the failure is shown. The cockpit lists the hook errors and, when chat is available, offers to have the agent fix them on the design line.

### 9.2 Overlap with uncommitted work

A design change can depend on work that was uncommitted when the design line started. In that case the change cannot be committed on its own.

- The cockpit identifies the files involved.
- It asks the developer whether to include their uncommitted changes to those files in the same commit, or to cancel.
- This is the main case where Apply asks for input.

### 9.3 Conflicts

If the source branch has moved and the merge conflicts, Apply stops without changing anything. The developer can ask the agent to resolve the conflict on the design line and then apply again.

### 9.4 Other source branch

If the developer has switched to a different branch, the cockpit asks whether to apply to the original branch or the current one.

## 10. Changes made outside the cockpit

*REQ_008*

While the cockpit is open, it watches the source branch and working tree. The developer does not need to refresh for those changes to appear.

- When the developer changes files outside the cockpit, those changes are brought into the design line as a new revision, and the snapshot is updated to match.
- If they conflict with design changes, the cockpit reports the conflict and leaves both sides intact.
- If a design-line edit is in progress, the outside change waits until that edit finishes.

## 11. Recovery

*REQ_052, REQ_053*

- State changes are written to cockpit state in one transaction, and the Git refs are then brought in line with it. On start, refs are resynchronised from cockpit state.
- Apply writes an intent record before it moves the branch and clears it when done. On start, an unfinished Apply is completed if the branch moved, or dropped otherwise.
- A variation left building by an interrupted session is marked Failed.
- A variation whose commit is missing is marked Failed.

## 12. Developer details

*REQ_043*

The main interface uses design language. A developer panel, closed by default, can show the technical record behind the current selection.

- The files and diff of a selected variation, or of the design line when a node is selected, labelled as Files and Diff.
- The source branch, the currently checked-out branch marked Current, and the private cockpit refs. This is not a list of recently visited branches.
- The revision log, with short commit names. Hovering an earlier revision shows Restore.
- The panel overlays the cockpit and can be resized from its top edge. Opening the selected node's source file is done from **Source** on the enlarged preview.

## 13. Removing the cockpit

*REQ_055*

`designspan remove` takes Designspan off the host project.

- The cockpit must be stopped first.
- Applied changes stay on the source branch and in the working tree.
- Unapplied design-line changes are kept unless the developer applies them first or runs `designspan remove --force`.
- Remaining variation workspaces, private refs, cockpit state and `.cockpit/` are deleted. The working tree is otherwise left as it is.
- If `AGENTS.md` only contained the cockpit pointer, that file is removed. Existing project instructions are kept.

## 14. Limits

- Repositories with no commits are not supported in the MVP.
- Submodules and Git LFS are not supported in the MVP.
- Monorepos are supported only when the Next.js app is the repository root, until tested otherwise.
