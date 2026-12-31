# Product Vision: Designspan

**Document:** `VISION.md`\
**Status:** Revised vision baseline\
**Version:** 0.3\
**Date:** 30 December 2026

------------------------------------------------------------------------

## 1. Vision statement

Create a visual design cockpit for AI-assisted application development
in which designers direct the design process, coding agents implement it
in the application's actual code, and the cockpit makes that
implementation visible, navigable and comparable.

The product gives designers fine-grained control over application design
without requiring them to manually construct interfaces in a
conventional visual editor. Designers work through conversation,
structured exploration and visual review. Agents handle code changes,
preview generation and version-control operations.

**The application itself is the design artefact.** The cockpit is the
environment for exploring, comparing, refining and selecting
implementations of that artefact.

The long-term goal is to make designing an application feel less like
drawing a specification that someone else must implement, and more like
directing and reviewing working software.

### 1.1 Primary audience

The product is built first for **developers who design**: developers who
make design decisions for the applications they build and want to
explore and choose between implementations quickly. Product designers
and agencies are secondary audiences for later stages.

## 2. The problem

AI coding agents can implement application interfaces quickly, but the
design process remains difficult to direct and review.

A designer may ask an agent to create a page or component, receive one
implementation, and then have to describe changes iteratively without a
clear way to explore alternatives. The agent may make broad changes,
lose the context of a particular component, or produce a result that is
difficult to compare with other possibilities.

Conventional design tools solve a different problem. They provide
hands-on control over visual artefacts, but those artefacts are separate
from the running application and must ultimately be translated into
code.

This creates several gaps:

-   **Limited design direction:** Designers can describe what they want,
    but lack a structured environment for exploring and choosing among
    alternatives.
-   **Weak comparison:** Alternative implementations are difficult to
    review consistently, particularly when they involve real components
    and application context.
-   **Disconnected artefacts:** A mock-up can diverge from the actual
    code and behaviour.
-   **Insufficient architectural context:** Design decisions are often
    made at page or screen level, while meaningful refinements may need
    to happen within nested components.
-   **Unstructured experimentation:** Trying alternatives can create
    confusing code changes, branches and merge operations.
-   **Unclear ownership:** The boundary between the designer's decisions
    and the agent's implementation work is not explicit.

The product addresses these gaps by making design exploration a
structured, architecture-aware workflow over the real application.

## 3. The proposed solution

The product is a local-first cockpit, distributed initially as an NPM
package, that integrates with an existing application and its coding
agent.

It provides a visual representation of the application's meaningful
architecture: pages, layouts, parent components and nested child
components. Each meaningful node can be inspected through a rendered
preview of its actual implementation.

A designer selects a node and uses chat, optionally supplemented by
structured exploration controls, to direct the agent. The agent creates
alternative implementations in isolated working contexts. The cockpit
renders those implementations and presents them for review.

The designer can:

1.  Navigate the application's architecture.
2.  Inspect the current design.
3.  Select a page or component as the scope of design work.
4.  Ask the agent to explore alternative designs.
5.  Review actual rendered implementations side by side.
6.  Inspect an alternative in isolation and in its parent or page
    context.
7.  Refine an alternative through conversation.
8.  Select a preferred implementation.
9.  Reject or discard alternatives that are not wanted.

The agent performs the implementation and the associated technical
operations. The cockpit makes the process understandable and gives the
designer control over the decisions.

## 4. Core product philosophy

### 4.1 Code is the design

The authoritative design is the actual application implementation.

The cockpit must show rendered output from the real code, not an
independently generated picture or a separately maintained mock-up
presented as though it were the implementation.

A preview may use fixtures, wrappers or a harness to render a component
independently, but it must import and render the real component. Any
differences between an isolated preview and the component's production
context must be made clear.

The goal is to minimise the gap between what is reviewed and what ships.

### 4.2 The designer directs; the agent implements

The designer should not need to manipulate every visual property
manually.

The designer provides direction, constraints, feedback and selection
decisions. The coding agent interprets those instructions, changes the
application code, runs checks and makes the result available for review.

The product should not gradually become a conventional drag-and-drop
editor. Direct manipulation may be useful in limited cases in the
future, but it is not the defining interaction.

### 4.3 Architecture-aware design

Design exploration follows the meaningful structure of the application.

The product should support design work at different levels, including:

-   Application and route.
-   Page.
-   Layout or major page region.
-   Parent component.
-   Nested child component.
-   Important internal element where there is a meaningful design reason
    to expose it.

The architecture tree is not intended to reproduce every DOM element. It
should represent meaningful design and implementation boundaries.

### 4.4 Default state first

The initial design focus is the default, normal state of each page and
component.

The designer should first establish what the application looks like and
how it is composed in its ordinary state. Secondary states---such as
hover, focus, active, disabled, loading, error and responsive
states---can be explored after the default state is established, where
relevant.

This is a prioritisation principle, not a prohibition on considering
accessibility, responsiveness, behaviour or other states early when they
materially affect the design.

### 4.5 Variations are first-class objects

Alternative designs should be explicit, identifiable and reviewable
objects in the cockpit.

A variation has a scope, a baseline, an implementation, a preview and a
lifecycle. Each refinement is saved as a revision of the same
variation, so the designer sees one evolving design and can undo
changes.

The designer should be able to compare, select, reject, archive or
discard variations without needing to understand Git.

Git branches or other isolated workspaces may be used to implement
variations, but branch names and Git operations are implementation
details rather than the primary user-facing model.

### 4.6 The existing project design system is respected

The cockpit should not impose a new design system on the application.

The agent should inspect and use the project's existing conventions,
components, tokens, styles, libraries and patterns. This may include
Tailwind, CSS variables, ShadCN, Material UI or a custom component
system.

The cockpit should help expose relevant project context to the agent,
not duplicate or replace the project's design system.

### 4.7 Exploration must be non-destructive

The current preferred implementation must remain protected while
alternatives are explored.

A variation should have a known baseline and a defined scope. Selecting
a variation must not silently overwrite unrelated work or revert changes
made elsewhere.

Integration into the current design should account for changes made
since the variation's baseline. The agent should detect conflicts,
reconcile changes and report uncertainty rather than silently applying
unsafe merges.

### 4.8 Context matters

A component can look good in isolation but fail in its actual
surroundings.

The product should support viewing a selected component at multiple
levels:

1.  **Isolated view:** the component rendered independently.
2.  **Parent context:** the component shown within its immediate parent.
3.  **Page context:** the component shown within the full page or
    relevant application route.

These views should reuse the same implementation wherever possible. They
should not require the agent to create separate designs for each
context.

## 5. The central experience: the cockpit

The cockpit is the primary visual workspace. Its central organising idea
is a visual tree of rendered previews laid out on the canvas, with
design variations branching from the node they change.

The intended experience has three primary areas.

### 5.1 Architecture navigation

A navigable outline represents the application's meaningful structure
and mirrors the visual tree on the canvas. Selecting a node in either
place selects it in both.

Nodes may represent pages, layouts, parent components and nested
components. The tree should make it easy to understand where a selected
component belongs and to move between levels.

Each node may display useful status information, such as:

-   Whether it has a current design.
-   Whether variations exist.
-   Whether a variation is being explored or reviewed.
-   Whether a preferred variation has been selected.
-   Whether its preview is current, stale or unavailable.

The architecture tree should be derived from the project and
supplemented with metadata where needed. It should not become a second
manually maintained source of truth.

### 5.2 Visual canvas

The canvas displays the application architecture as a visual tree. Each
node shows a rendered preview of its actual implementation, and the
connections between nodes show how pages and components nest.

-   Pages, layouts and components appear as preview nodes in the tree.
-   Variations appear as branches from the node they change, so the
    current design and its alternatives are visible in one place.
-   Refining a variation updates that same card in place.
-   A new variation branches from an existing one only when the
    designer asks for a separate alternative.
-   Branches can be expanded and collapsed to keep large applications
    manageable.
-   Selecting a node or variation sets the scope for the agent
    conversation.
-   The designer can enlarge a node or variation and inspect it in its
    parent and page context.

The canvas should support visual comparison without requiring the
designer to open separate browser windows or manually assemble
screenshots.

The tree layout is generated from the architecture. The designer does
not arrange or draw nodes by hand.

### 5.3 Agent conversation

A chat panel provides the primary means of directing implementation. The
cockpit starts and drives an existing coding agent on the designer's
behalf, so the designer can direct work without leaving the cockpit.
Designers who prefer to work in their own agent should also be able to
do so through the same integration contract.

The selected architecture node should provide context to the
conversation automatically. The designer should not need to repeatedly
explain which component or page they are discussing.

The designer can request a design, constrain an exploration, ask for
alternatives, explain preferences, or request refinements. The agent
should communicate what it changed, what it could not render or verify,
and what needs review.

Structured controls may complement chat for repeatable exploration
settings, such as the number of alternatives or the aspects of a design
that may change. They should not replace natural-language direction.

## 6. Architecture and visualisation model

The product should distinguish between the application's source, cockpit
metadata and rendered previews.

### 6.1 Application source code

The existing project source code is authoritative for implementation.
The cockpit must not maintain a competing implementation of the
application.

### 6.2 Architecture model

The cockpit maintains a derived model of meaningful application
structure.

The model may combine:

-   Static analysis of source code and imports.
-   Framework-specific route and layout discovery.
-   Explicit metadata or annotations.
-   Agent-assisted interpretation of relationships and design
    boundaries.
-   Runtime information where necessary to verify rendering.

The model should identify meaningful pages and components, their
relationships, source locations and available preview strategies.

The model must be refreshable when code changes outside the cockpit.

### 6.3 Preview and rendering system

The preview system renders actual application code.

For pages, it should use the application's real route and runtime
wherever practical.

For components, it may use generated or configured preview harnesses
that import the actual component and provide suitable props, fixtures
and required providers.

The system should account for components that depend on routing,
application context, authentication, global state, data fetching or
other runtime services. It should provide suitable fixtures or context,
or clearly report when a faithful preview cannot be produced.

Browser automation and screenshot capture may be used to make previews
available to the cockpit. The implementation should preserve the ability
to inspect the running result at appropriate viewport sizes.

### 6.4 Preview fidelity

The cockpit should distinguish between:

-   A faithful preview of the actual application route.
-   An isolated component preview using fixtures.
-   A contextual preview using a harness.
-   A preview that is incomplete or cannot reproduce required
    application context.

A preview must not imply a level of fidelity that it does not have.

## 7. Variations and design decisions

A variation is an alternative implementation associated with a specific
architectural scope.

A variation should have, at minimum:

-   A unique identity.
-   A target architecture node.
-   A baseline identifying the starting implementation.
-   An implementation workspace or reference.
-   A rendered preview or an explicit preview failure state.
-   A lifecycle status.
-   A history of its revisions.
-   A record of its parent variation, if it was duplicated from
    another variation.
-   A summary of the intended design direction and relevant agent
    changes.

### 7.1 Independent exploration

The designer can ask for multiple alternatives based on the same
baseline.

For example, the designer may ask for three alternative layouts for a
statistics component while keeping the existing typography, colour
palette and spacing system.

Each alternative should be independently reviewable and should not
contaminate the others.

### 7.2 Incremental refinement

A designer may prefer one alternative but want to refine it.

The agent updates that variation in place. Each change is saved as a
revision, so the designer can undo it or ask the agent to revert it. The
designer sees only the latest result.

When the designer wants to keep the original alongside a modified
version, they can duplicate the variation and change the copy.

### 7.3 Variation lifecycle

The product should support meaningful states such as:

-   **Candidate:** available for review.
-   **Preferred:** selected as the desired implementation.
-   **Rejected:** not chosen.
-   **Archived:** retained for reference.
-   **Integrated:** incorporated into the current design.
-   **Discarded:** implementation workspace removed when safe to do so.

These states are internal. The designer sees a simpler view: a variation
is being built, ready, chosen or failed. Choosing a variation integrates
it in one action, and the system still records selection and
integration separately.

### 7.4 Git is an implementation mechanism

Git is a natural mechanism for isolating and integrating code
variations, but the user-facing variation model should not be tied
rigidly to one branch per design forever.

A branch may be created for an active variation. The system should
preserve its baseline and scope, and should manage branch creation,
checkout, integration and cleanup through the agent or cockpit
infrastructure.

The system must account for concurrent changes and avoid blindly merging
a stale branch over newer work. Scoped changes, rebasing, cherry-picking
or other safe integration strategies may be appropriate depending on the
project.

Version control should feel like autosave. The cockpit works on its own
design line, which starts from the developer's current branch and
includes any uncommitted changes. Every change is saved automatically
and can be undone. The developer applies the result to their own branch
with one action. The system asks for input only when it cannot proceed
safely on its own.

## 8. Agent responsibilities and integration

The product is designed to work with existing coding agents rather than
requiring its own proprietary coding agent.

The cockpit and its supporting package should provide a clear
integration contract. The contract should support two modes:

-   **Cockpit-driven:** the cockpit launches and drives an existing
    coding agent from its chat panel. This is the primary mode and the
    first to be delivered, starting with Grok Build.
-   **External:** the designer works in their own coding agent, which
    reads context from the cockpit and uses the same operations.

In both modes the agent remains an existing coding agent. The product
supplies the connection, the context and the operations.

The agent is responsible for:

-   Inspecting the project and understanding its conventions.
-   Discovering or updating architectural information.
-   Understanding the selected design scope.
-   Respecting the existing design system.
-   Implementing requested designs in actual source code.
-   Creating and managing isolated variations.
-   Preparing component preview harnesses or fixtures where required.
-   Running the application and relevant checks.
-   Making previews available for review.
-   Reporting changes, limitations and failures.
-   Integrating a selected variation safely.

The cockpit and package are responsible for providing:

-   A discoverable architecture and selection context.
-   Variation identity and lifecycle information.
-   Preview and capture infrastructure.
-   Structured operations for the agent.
-   A visual review and comparison interface.
-   Project-level instructions and integration documentation.
-   Guardrails around non-destructive exploration and selection.

Potential integration mechanisms include project instructions such as
`AGENTS.md`, command-line operations and an MCP server. These mechanisms
should be complementary where possible. The product should not assume
that every coding agent supports the same integration protocol.

The agent should be able to understand the system from explicit
documentation and structured operations rather than relying on implicit
conventions.

## 9. Project compatibility and design-system awareness

The initial product should target a deliberately narrow and
well-supported project environment, likely React and Next.js with
TypeScript.

The long-term architecture should allow additional framework adapters.

The cockpit should integrate with the host project rather than require
the application to be rebuilt around the cockpit.

The agent should inspect the existing project to identify:

-   Framework and routing conventions.
-   Component structure and naming.
-   Styling approach and design tokens.
-   Existing component libraries.
-   Shared layouts and providers.
-   Relevant scripts and development commands.
-   Testing and quality checks.

The product should not automatically replace existing libraries,
introduce a competing component system or rewrite established
conventions simply to make previews easier.

Where the project lacks a clear design system, the agent may propose or
establish conventions, but this should be an explicit design decision
rather than an invisible side effect of installing the cockpit.

## 10. Intended end-to-end workflow

The long-term workflow is:

1.  **Initialise:** Install and initialise the cockpit in an existing
    application.
2.  **Discover:** Inspect the project and build a meaningful
    architecture representation.
3.  **Establish the default state:** Render the current implementation
    of relevant pages and components in their default state.
4.  **Select scope:** The designer selects a page or component in the
    architecture tree.
5.  **Direct exploration:** The designer describes the desired outcome
    and constraints through chat or structured controls.
6.  **Implement alternatives:** The agent creates isolated variations
    from a known baseline.
7.  **Render:** The preview system renders actual implementations.
8.  **Review:** The designer compares alternatives, including isolated
    and contextual views.
9.  **Refine:** The designer requests changes to a candidate and the
    agent creates or updates an implementation.
10. **Choose:** The designer chooses a variation, and the system safely
    incorporates it into the current design.
11. **Continue:** The designer moves to another architectural node or
    explores further states and refinements.
12. **Apply:** The designer applies the finished design to their own
    branch.

## 11. What the product is not

The product should not be defined or evaluated as:

-   A direct replacement for Figma or other conventional design tools.
-   A freeform drawing or vector-editing environment.
-   A visual editor in which every layout and style must be manually
    manipulated.
-   A mock-up generator disconnected from application source code.
-   A replacement for the host project's design system.
-   A new coding agent that must own all implementation work.
-   A Git client whose primary audience is developers managing branches.
-   A system that automatically treats every DOM element as a design
    component.

The product may adopt useful ideas from design tools, visual development
environments and source-control systems, but its distinctive purpose is
architecture-aware, agent-driven design exploration over real
application code.

## 12. Long-term capabilities

The complete product may eventually support:

-   Multiple frameworks and project types through adapters.
-   Rich component-level and nested-component exploration.
-   Side-by-side variation comparisons.
-   Parent and page context previews.
-   Responsive viewport exploration.
-   Default and secondary interaction-state workflows.
-   Structured design exploration constraints.
-   Design-system inspection and guidance.
-   Variation ancestry and decision history.
-   Safe scoped integration of selected implementations.
-   Multiple coding agents and integration protocols.
-   Client-facing review and approval.
-   Collaborative design review.
-   Reusable exploration patterns and project workflows.

These are part of the long-term direction, not commitments that every
capability must appear in the first release.

## 13. MVP strategy and protection of the vision

The MVP is a deliberately limited first implementation of the product
vision. It must not redefine the product around whatever is easiest to
demonstrate.

The first release should test the central proposition:

**Can a designer select a meaningful part of a real application, ask an
AI coding agent to create alternative implementations, review those
implementations visually, and select a preferred result through a
coherent cockpit?**

A credible initial MVP is likely to include:

-   Local installation and initialisation in a supported Next.js
    project.
-   Basic discovery of pages and meaningful components.
-   A visual tree of previews on the canvas, with variations branching
    from their node.
-   Actual page previews.
-   A practical mechanism for rendering selected components.
-   Agent instructions and a basic integration interface.
-   Cockpit-driven chat that directs an existing coding agent.
-   A small number of Git-backed variations.
-   Visual review of alternatives.
-   Selection and safe integration of a preferred variation.
-   Discarding unwanted experiments.

The MVP may defer broader framework support, sophisticated
collaboration, extensive responsive workflows, advanced
interaction-state exploration and highly automated architecture
discovery.

However, the underlying design should preserve a path towards these
capabilities.

For every deferred capability, the project should record whether it is:

-   Not needed by the product vision.
-   Intentionally deferred from the MVP.
-   Partially supported by MVP infrastructure.
-   A known architectural constraint or future migration concern.

MVP convenience should not silently invalidate the core principles. In
particular, the MVP should preserve actual-code previews,
architecture-aware scope, variation identity and baseline tracking, and
non-destructive selection.

## 14. Measures of success

The product should ultimately be judged by whether it makes design
direction and review more effective, not by the number of AI-generated
screens.

Useful measures include:

-   A designer can understand and navigate the meaningful architecture
    of an existing application.
-   A selected component can be previewed using its actual
    implementation.
-   A designer can request and review multiple alternatives without
    manually managing Git.
-   Alternatives can be compared consistently and in context.
-   The selected implementation can be integrated without losing
    unrelated work.
-   The agent respects the existing project's design system and
    conventions.
-   Designers can make useful design decisions without needing to edit
    source code directly.
-   The cockpit reduces the gap between design approval and working
    implementation.

The MVP should test the core workflow with a real application and real
code, rather than relying on a simulated interface.

## 15. Guiding statement

> The purpose of this product is to give designers fine-grained control
> over AI-driven application design without requiring them to manually
> create the design.
>
> The application itself is the design artefact. The cockpit provides an
> architecture-aware visual environment for exploring, comparing,
> refining and selecting alternative implementations.
>
> The coding agent is responsible for implementation. The designer is
> responsible for creative direction and design decisions.
>
> The default state is the starting point for design exploration.
> Meaningful pages and components can be explored at different levels of
> the application architecture, and alternatives must be reviewable as
> actual rendered code.
>
> The MVP is an initial implementation of this vision, not a
> redefinition of the product.
