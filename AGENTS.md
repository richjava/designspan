# Project guide

This repository is Designspan, a local tool for exploring and choosing design variations of a real application with a coding agent. The visual workspace is the cockpit.

## Read first

- `docs/VISION.md` and `docs/PRODUCT_PRINCIPLES.md` before any significant change.
- `docs/CONCEPTS.md` for the vocabulary to use in code, UI and docs.
- `docs/MVP_SCOPE.md` for what is currently being built.

## Documents

| Document | Use for |
|---|---|
| `README.md` | Getting started and using the cockpit |
| `docs/PRODUCT_REQUIREMENTS.md` | Requirements and acceptance criteria |
| `docs/UX_AND_INTERACTION.md` | Cockpit behaviour |
| `docs/DESIGN_SYSTEM.md` | Cockpit visual design and components |
| `docs/TECHNICAL_ARCHITECTURE.md` | System structure |
| `docs/VARIATIONS_AND_GIT.md` | Design line, variations and Git |
| `docs/AGENT_INTEGRATION.md` | Contract with coding agents |
| `docs/ROADMAP.md` | Delivery stages |
| `docs/DECISIONS.md` | Past decisions |
| `docs/VALIDATION.md` | Results of technical experiments |

## Working rules

- Reference the relevant `REQ_` IDs when implementing a feature.
- Stay within `docs/MVP_SCOPE.md` unless asked otherwise.
- Never modify a user's working tree or branches except through Apply.
- Keep Next.js code in the framework adapter and agent-specific code in the agent adapter.
- Build cockpit UI from the design system. Do not use raw colours or spacing.
- Follow the UI SDK skill in `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` when working with UI SDK.

## Keeping docs current

- Update the affected documents in the same change as the code.
- Record significant decisions in `docs/DECISIONS.md`.
- If code and docs disagree, raise it rather than silently choosing one.

## Commands

- `npm test` runs the tests.
- `npm run typecheck` checks types.
- `npm run build` builds the package.
- `npm pack --dry-run` shows the files that would be published.
- `node scripts/fixture-repo.mjs` creates a Git copy of the sample app in `.scratch/fixture`.
- `node dist/cli.js -C .scratch/fixture` starts the cockpit on that copy.
- `npm run dev:ui` serves the UI, with the design system gallery at `/gallery`.
