# Product Principles: Designspan

**Document:** `PRODUCT_PRINCIPLES.md`\
**Status:** Revised principles baseline\
**Version:** 0.3\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `CONCEPTS.md`

------------------------------------------------------------------------

## 1. Purpose

This document defines the principles that should guide product design,
technical architecture and implementation decisions for
Designspan.

The principles are intended to remain stable as the product evolves.
They describe what must remain true about the product, even when
individual features, implementation technologies or MVP priorities
change.

When a proposed feature or technical decision conflicts with a
principle, the conflict must be made explicit and resolved deliberately.
A short-term implementation convenience must not silently redefine the
product.

## 2. Core principles

### PP_001 --- The application code is the design

**Principle**

The actual application implementation is the authoritative design
artefact.

**Implications**

-   Visual previews must be rendered from real application code.
-   The cockpit must not present independently generated mock-ups as
    though they were implemented designs.
-   Component previews may use fixtures, wrappers or harnesses, but must
    render the actual component.
-   Design approval should relate to an identifiable implementation.
-   The product should minimise divergence between what is reviewed and
    what is delivered.

**Avoid**

Building a parallel design representation that must later be translated
into application code.

### PP_002 --- The designer directs; the agent implements

**Principle**

The designer provides creative direction and makes design decisions. The
coding agent performs implementation work.

**Implications**

-   Chat is a primary design-direction mechanism.
-   The cockpit drives an existing coding agent from its chat panel, and
    an agent used outside the cockpit can work through the same
    contract.
-   The selected architecture node should provide context to the agent
    automatically.
-   The agent should explain what it changed and make the result
    available for review.
-   Designers should not need to manage source files, Git branches or
    build commands during the normal workflow.
-   The product should make design decisions easy without requiring
    manual CSS or layout editing.

**Avoid**

Turning the cockpit into a conventional visual editor where the designer
must manually construct the interface.

### PP_003 --- Design exploration follows application architecture

**Principle**

The product organises design work around meaningful pages, layouts and
nested components in the real application.

**Implications**

-   The architecture tree should reflect meaningful implementation and
    design boundaries.
-   The canvas should present that architecture as a visual tree of
    rendered previews.
-   Designers should be able to select and work at different
    architectural levels.
-   Component-level exploration should retain awareness of the
    component's parent and page.
-   Architecture information should be derived from source and runtime
    evidence, with metadata where needed.
-   The architecture representation should be refreshable when the
    application changes outside the cockpit.

**Avoid**

Treating the application as a flat collection of screenshots or exposing
every DOM element as a design node.

### PP_004 --- Establish the default state first

**Principle**

The normal, default state is the primary starting point for design
exploration.

**Implications**

-   The initial design workflow should establish the default appearance
    and composition of pages and components.
-   Variations should initially focus on the default state unless
    another state is explicitly selected.
-   Secondary states can be explored after the default state is established,
    where appropriate.
-   Accessibility, responsive behaviour and essential interaction
    requirements must still inform the default state.

**Avoid**

Allowing the initial workflow to become an unstructured exploration of
every possible state before the core experience is established.

### PP_005 --- Variations are first-class product objects

**Principle**

A design alternative is a distinct, identifiable object in the cockpit,
not merely an incidental Git branch or an overwritten version of a file.

**Implications**

-   Each variation has a unique identity and a defined architectural
    scope.
-   Each variation records its baseline.
-   Variations can be compared, refined, selected, rejected, archived or
    discarded.
-   Refinements are saved as revisions of the same variation.
-   A variation may be duplicated when the designer wants a separate
    alternative based on it.
-   Variations are shown on the canvas as branches from the node or
    variation they derive from.
-   The cockpit's logical variation model is independent of the
    underlying Git implementation.

**Avoid**

Making users understand or manage Git branches to understand their
design alternatives.

### PP_006 --- Exploration is non-destructive

**Principle**

Experimentation must not put the current preferred implementation or
unrelated work at risk.

**Implications**

-   Variations must be isolated from the current design while being
    explored.
-   Baselines and scopes must be recorded.
-   Integration must account for changes made after a variation was
    created.
-   Conflicts and uncertain outcomes must be surfaced.
-   Discarding an experiment must not remove unrelated work.
-   The system should preserve enough information to explain what was
    selected and integrated.

**Avoid**

Blindly merging stale branches or overwriting current code when a
designer selects a variation.

### PP_007 --- Review components in context

**Principle**

A design must be understandable both as an individual component and as
part of the larger application.

**Implications**

The product should progressively support three complementary
perspectives:

1.  **Isolated:** the selected component rendered independently.
2.  **Parent context:** the component rendered within its immediate
    parent.
3.  **Page context:** the component rendered within the relevant page or
    route.

-   Context views should use the same underlying implementation.
-   Preview limitations and fixture differences should be visible.
-   Designers should be able to move between perspectives without losing
    the selected design scope.

**Avoid**

Treating an isolated component screenshot as sufficient evidence that a
design works in the application.

### PP_008 --- Respect the host project's design system

**Principle**

The product works with the design system and engineering conventions
already present in the project.

**Implications**

-   Agents should inspect existing tokens, styles, components, libraries
    and patterns before implementing changes.
-   Existing components should be reused where appropriate.
-   The cockpit should not require a particular styling library or
    component system.
-   Any proposed design-system changes should be explicit.
-   Project conventions should be preserved unless the designer
    deliberately asks to change them.

**Avoid**

Introducing a competing design system or rewriting project conventions
simply to simplify cockpit implementation.

### PP_009 --- The architecture model is derived, not authoritative

**Principle**

The application source code remains authoritative. Cockpit architecture
data is a derived and useful representation of that source.

**Implications**

-   Architecture discovery should combine static analysis, framework
    knowledge, metadata and agent interpretation where useful.
-   The model should identify meaningful design boundaries rather than
    reproduce the complete DOM.
-   The model should be refreshable after external code changes.
-   Metadata should describe relationships and preview information that
    cannot be reliably inferred.
-   Stale or uncertain architecture information should be detectable.

**Avoid**

Requiring developers to maintain a complete duplicate application
hierarchy by hand.

### PP_010 --- Preview fidelity must be honest

**Principle**

The cockpit must accurately communicate what a preview represents and
what it does not.

**Implications**

-   Page previews should use the real application route wherever
    practical.
-   Isolated component previews may use fixtures and preview harnesses.
-   Required providers, routing, state and data dependencies should be
    reproduced where possible.
-   Incomplete, stale or failed previews should be identified.
-   The system should not claim that a preview is production-equivalent
    when important context is missing.

**Avoid**

Showing a convenient but misleading rendering that gives the designer
false confidence.

### PP_011 --- The agent integration should be explicit and portable

**Principle**

The product should integrate with existing coding agents through
documented capabilities and contracts, without depending unnecessarily
on one agent or protocol.

**Implications**

-   Agent instructions and available operations should be documented.
-   The agent should be able to discover architecture, selection and
    variation context.
-   Operations should have clear inputs, outputs and failure behaviour.
-   MCP, project instructions and CLI operations may complement one
    another.
-   Framework-specific behaviour should be separated from agent
    integration where possible.

**Avoid**

Embedding the entire product workflow in undocumented prompts or relying
on one agent's private behaviour.

### PP_012 --- Keep the user-facing model simpler than the implementation

**Principle**

The cockpit should express the workflow in design language, while hiding
implementation complexity where possible.

**Implications**

-   Designers work with pages, components, alternatives, preferences and
    decisions.
-   Git branches, worktrees, commits, preview processes and merge
    strategies remain behind the scenes.
-   Technical details can be available for developers when useful.
-   The interface should make the current state and next meaningful
    action clear.

**Avoid**

Exposing raw Git terminology as the primary way to manage design
exploration.

### PP_013 --- Build for progressive capability

**Principle**

The product should deliver useful capabilities incrementally without
compromising the long-term architecture.

**Implications**

-   The MVP should validate the core workflow with a narrow supported
    project environment.
-   Deferred capabilities should be recorded explicitly.
-   Interfaces should allow future framework, rendering and agent
    adapters where justified.
-   MVP shortcuts should be documented with their limitations and
    migration implications.
-   The product should avoid premature generalisation that makes the
    first release unnecessarily complex.

**Avoid**

Either building the entire long-term platform before validating the
workflow, or making MVP decisions that permanently block the vision.

### PP_014 --- Make design decisions traceable

**Principle**

Important design explorations and selections should leave enough history
to understand how the current implementation was reached.

**Implications**

-   Variations should record their origin and baseline.
-   The preferred selection should be identifiable.
-   The agent should provide a concise summary of implementation
    changes.
-   The system should distinguish selection from successful integration.
-   Useful decision history should survive the removal of temporary
    variation workspaces.

**Avoid**

Losing the reasoning and provenance behind the current design when
temporary branches are deleted.

### PP_015 --- Keep the designer moving

**Principle**

The designer can work quickly with few interruptions, while a capable
version-control system runs underneath.

**Implications**

-   Changes are saved automatically as revisions.
-   Changes, choices and discards can be undone.
-   Version-control work happens without the designer managing it.
-   The system asks for input only when it cannot proceed safely or the
    decision is genuinely the designer's.
-   Routine actions take one step. Internal states are shown only when
    they matter to the designer.
-   Work in progress does not block the rest of the cockpit.

**Avoid**

Confirmation prompts, manual saves or Git steps for routine, reversible
actions.

## 3. Decision review checklist

Use this checklist when evaluating a significant product or technical
proposal.

1.  Does it preserve actual application code as the authoritative
    design?
2.  Does it keep the designer in control of creative direction and
    selection?
3.  Does it support meaningful architecture-level navigation and scope?
4.  Does it respect the default-state-first workflow?
5.  Does it treat variations as identifiable, scoped objects?
6.  Does it protect the current design and unrelated work?
7.  Can the result be reviewed in the context where it will be used?
8.  Does it respect the host project's existing design system?
9.  Does it avoid creating a competing source of truth?
10. Does it communicate preview fidelity honestly?
11. Is the agent contract explicit and reasonably portable?
12. Does it keep technical complexity out of the normal designer
    workflow?
13. Does it preserve a credible path from the MVP to the full vision?
14. Does it retain useful design-decision history?
15. Does it let the designer keep moving without unnecessary
    interruption?

A proposal does not need to satisfy every principle in full in the MVP.
If a principle is deferred or only partially supported, the limitation
must be documented rather than silently ignored.

## 4. Handling conflicts and exceptions

Principles may occasionally conflict. For example, a highly faithful
component preview may require substantial application context, while the
designer wants a fast isolated preview.

When this happens:

1.  Identify the principles in tension.
2.  Explain the trade-off and user impact.
3.  Choose the least harmful approach for the current stage.
4.  Record any lasting exception in `DECISIONS.md`.
5.  Record any deferred capability in `ROADMAP.md` or `MVP_SCOPE.md`.
6.  Revisit the exception when the relevant capability is developed.

An exception should be explicit, scoped and reviewable. It should not
become an undocumented change to the product's philosophy.

## 5. Relationship to other documents

-   `VISION.md` describes what the product is intended to become and
    why.
-   `PRODUCT_PRINCIPLES.md` defines the rules that guide product and
    technical decisions.
-   `CONCEPTS.md` defines the product vocabulary.
-   `PRODUCT_REQUIREMENTS.md` specifies the capabilities the product
    must provide.
-   `UX_AND_INTERACTION.md` describes the user experience and
    interaction behaviour.
-   `DESIGN_SYSTEM.md` defines the visual design of the cockpit.
-   `TECHNICAL_ARCHITECTURE.md` describes the system structure and
    technical mechanisms.
-   `AGENT_INTEGRATION.md` defines the contract with coding agents.
-   `VARIATIONS_AND_GIT.md` specifies variation identity, lifecycle and
    version-control behaviour.
-   `ROADMAP.md` describes staged evolution.
-   `MVP_SCOPE.md` defines the first release and what is deferred.
-   `DECISIONS.md` records significant decisions and exceptions.

## 6. Guiding summary

The cockpit is not a place to draw a separate representation of an
application. It is a place to direct the design of the real application.

The designer chooses what to explore and what to prefer. The agent
implements. The architecture tree provides structure, the canvas
provides visual evidence, and variations make experimentation
manageable.

Every implementation decision should preserve that relationship.
