# Roadmap: Designspan

**Document:** `ROADMAP.md`\
**Status:** Draft for review\
**Version:** 0.1\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `PRODUCT_REQUIREMENTS.md`, `MVP_SCOPE.md`, `TECHNICAL_ARCHITECTURE.md`

------------------------------------------------------------------------

## 1. Purpose

This roadmap sets out the stages from the first experiments to the full product. Each requirement in `PRODUCT_REQUIREMENTS.md` belongs to one stage. Stages are ordered by what they prove, and later stages may be reordered as the product is tested with users.

## 2. Stage 0: Technical validation

**Goal:** Prove the riskiest technical assumptions before building the product.

- Share dependencies with a Git worktree and run Next.js there.
- Switch a running dev server between variations and measure the reload time.
- Mount a preview route inside a worktree without committing it.
- Drive a Grok Build agent across worktrees.
- Discover a useful component tree from a real project.
- Apply design changes onto a working tree that has uncommitted edits.

**Exit:** Each risk in `TECHNICAL_ARCHITECTURE.md` section 15 has a working approach or a recorded alternative.

## 3. Stage 1: MVP

**Goal:** Show that a developer can explore, refine and choose real implementations of their app from the cockpit.

The MVP covers one Next.js App Router project, the visual tree, cockpit-driven chat with Grok Build, variations, revisions with undo, and applying to the source branch. `MVP_SCOPE.md` defines it exactly.

**Exit:** The success criteria in `MVP_SCOPE.md` are met on a real project.

## 4. Stage 2: Design exploration

**Goal:** Make reviewing and comparing designs richer.

| Requirement | Capability |
|---|---|
| REQ_009 | Identify shared components |
| REQ_010 | Report uncertain discovery |
| REQ_016 | Context previews |
| REQ_017 | Live previews |
| REQ_031 | Create a missing page or component |
| REQ_042 | Decision history |
| REQ_047 | External agent mode |
| REQ_051 | Flag design-system changes |
| REQ_060 | Cockpit accessibility |
| REQ_069 | Keyboard shortcut sheet |
| REQ_023 | Node search |
| REQ_008 | Live watching of outside changes |
| REQ_012 | Automatic preview harnesses |
| REQ_029 | Parallel implementation of variations |
| REQ_037 | Agent correction of out-of-scope changes |
| REQ_043 | Developer details panel |
| REQ_063 | Browsable revision history |
| REQ_067 | Queued requests |
| REQ_038 | Archived variations |

This stage also completes the parts of MVP requirements that were limited in the MVP, and adds archived variations and parallel implementation of variations.

**Exit:** A developer can judge a variation in its page context and compare options directly.

## 5. Stage 3: Design control

**Goal:** Give more structured control over what is explored.

| Requirement | Capability |
|---|---|
| REQ_018 | Viewport sizes |
| REQ_033 | Structured exploration constraints |
| REQ_034 | Secondary states |
| REQ_050 | Design-system context |
| REQ_055 | Clean removal |
| REQ_070 | App / Design system switch |
| REQ_071 | Design-system configuration |
| REQ_072 | Nested design-system containers, library led by used app components |
| REQ_073 | Design-system setup and refresh, populating every node including the Component library |
| REQ_074 | Chat scope for design-system containers |
| REQ_075 | Agent work on the design system |
| REQ_076 | Site view of the running design-line application |
| REQ_077 | Selected Site scope outlined on the live page |

**Exit:** A developer can move from the default state to responsive and interaction states in the same workflow.

## 6. Stage 4: Mature cockpit

**Goal:** Broaden the platforms and agents.

| Requirement | Capability |
|---|---|
| REQ_004 | Additional frameworks |
| REQ_048 | More cockpit-driven agents |

REQ_056, REQ_057 and REQ_058 are withdrawn. See DEC_058 and DEC_059.

## 7. Changing the roadmap

Moving a requirement between stages is recorded by updating its stage in `PRODUCT_REQUIREMENTS.md` and this document. Removing a requirement from the product is recorded in `DECISIONS.md`.
