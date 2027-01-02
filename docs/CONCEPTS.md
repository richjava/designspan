# Concepts: Designspan

**Document:** `CONCEPTS.md`\
**Status:** Draft for review\
**Version:** 0.3\
**Date:** 30 December 2026\
**Related documents:** `VISION.md`, `PRODUCT_PRINCIPLES.md`, `PRODUCT_REQUIREMENTS.md`

------------------------------------------------------------------------

## 1. Purpose

This document defines the vocabulary of Designspan. Requirements, architecture, interface copy and agent instructions should use these terms with the meanings given here.

Where a term is easy to confuse with another, the entry says how they differ.

## 2. People and systems

| Term | Definition |
|---|---|
| **Designer** | The person who directs the design and makes design decisions in the cockpit. The primary audience is developers who design. |
| **Developer** | A person who works directly on the host project's code. One person may be both designer and developer. |
| **Coding agent** | An existing AI coding agent that inspects and modifies the host project's source code. The product integrates with coding agents and does not provide its own. |
| **Host project** | The application repository in which the cockpit is installed. |
| **Cockpit** | The local visual workspace in which the designer navigates the architecture, reviews previews and variations, and directs the coding agent. |
| **Package** | The installable Designspan library and command-line tooling that provide the cockpit, its infrastructure and the agent contract. |
| **Design system** | The host project's existing tokens, styles, components, libraries and conventions. |
| **Design system canvas** | The cockpit view that shows the host design system as nested containers of foundations and library components. It is separate from the application architecture canvas. |
| **Design system container** | A labelled group on the design system canvas, such as Foundations, Colour, or a library component. Any container can be selected, including an empty one. |
| **Foundations** | The design-system containers for colour, typography, grid and layout, spacing, corners, iconography and motion. Iconography holds Tokens and Icons. Missing pieces stay visible so they can be created. |
| **Component library** | The design-system containers for reusable host components and their specimens. The library leads with components the app uses, one entry per definition, including used primitives that stay off the application architecture tree. Unused library components stay visible and are marked Unused until they are removed from the library. Pages and layouts stay on the App canvas. |
| **Design system configuration** | The committed `.cockpit/design-system.json` file that names the container tree, source files, token names and library components. Setup populates every node in that tree. The host code remains the source of the values. |

## 3. Architecture

| Term | Definition |
|---|---|
| **Architecture** | The meaningful structure of the host project: its application, routes, pages, layouts and nested components. |
| **Architecture model** | The cockpit's derived representation of the architecture, supplemented by metadata where needed. The source code remains authoritative. |
| **Architecture node** | One meaningful page, layout, component or internal element in the architecture model. Shortened to **node**. |
| **Node type** | The kind of node: application, route, page, layout, component or element. |
| **Element node** | An important part inside a component that is exposed as a node because there is a design reason to work on it. |
| **Parent node** | The node that directly contains another node. |
| **Child node** | A node directly contained by another node. |
| **Page node** | The node representing the page or route in which a node is used. |
| **Shared component** | A component definition used in more than one place in the architecture. |
| **Usage** | One place where a shared component appears in the architecture. |
| **Architecture metadata** | Supplementary information about nodes, relationships and previews that cannot be reliably inferred from source code. |
| **Discovery** | The process of building or refreshing the architecture model from source code, framework knowledge, metadata, agent input and runtime evidence. |
| **Uncertain relationship** | A node or parent-child link that discovery could not confirm. It stays in the tree until the designer or agent confirms, hides or reparents it. |
| **Scope** | The node, variation or design-system container that a design request applies to. It normally comes from the selection and may be inferred by the agent. |

### 3.1 Nodes and shared components

A node represents a component in a particular place in the architecture. When a shared component appears in several places, each usage is a separate node, and those nodes refer to the same component definition.

By default, a variation of a shared component changes the component definition and therefore every usage. The cockpit shows which other usages are affected. A variation limited to one usage is possible only when the designer asks for it and the agent can implement it explicitly.

## 4. States and the current design

| Term | Definition |
|---|---|
| **Default state** | The ordinary, resting presentation of a page or component, shown with representative content. |
| **Secondary state** | Any other presentation of a node, such as hover, focus, active, disabled, loading, empty, error or a different viewport size. |
| **Current design** | The implementation presently in effect on the design line. |
| **Source branch** | The developer's own branch from which design work started. |
| **Design line** | The cockpit-managed working line of the host project. It starts from the source branch, including any uncommitted changes, and receives chosen variations and direct edits. |
| **Commit** | The cockpit action that writes the design-line changes to the source branch as one Git commit. |

"Default" on its own is avoided. Use **default state** for a UI state and **current design** for an implementation.

## 5. Canvas and previews

| Term | Definition |
|---|---|
| **Canvas** | The cockpit area that displays the visual tree of the application, the nested containers of the design system, or the running site. |
| **Site view** | The cockpit view that shows the running design-line application under the header, starting at `/`. It is the current design, not a capture and not a selected variation. The selected architecture node is outlined on that live page. |
| **Visual tree** | The layout on the canvas in which architecture nodes appear as preview cards connected by their parent-child relationships. |
| **Navigation outline** | A compact list of the active canvas: the architecture tree on App and Site, or the design-system containers on Design system. The cockpit labels this panel **Navigator**. |
| **Preview** | A rendered view of an actual implementation of a node or variation. |
| **Isolated preview** | A node rendered on its own. |
| **Parent-context preview** | A node shown within its parent node. |
| **Page-context preview** | A node shown within its page node. |
| **Context preview** | Either a parent-context or a page-context preview. |
| **Preview harness** | Supporting code that renders an actual component with suitable props, fixtures and providers. |
| **Fixture** | Representative data supplied to a preview. |
| **Fidelity** | How closely a preview matches the implementation as it runs in the application. |
| **Stale preview** | A preview produced from an earlier version of its implementation. |
| **Change register** | The record of foundation, component and helper files changed in a design-line revision, used to decide which previews to recapture. |
| **Capture** | A stored image of a preview, tied to the implementation version it was taken from. |
| **Live preview** | A running, interactive preview of a node or variation, using the same implementation version as the capture. The Site view uses the same running implementation for the whole application. |

### 5.1 Fidelity levels

| Level | Meaning |
|---|---|
| **Route** | Rendered through the application's real route and runtime. |
| **Harnessed** | Rendered through a preview harness with the required context supplied. |
| **Partial** | Rendered, but some required context is missing or approximated. |
| **Unavailable** | Could not be rendered. The reason is shown. |

## 6. Exploration and variations

| Term | Definition |
|---|---|
| **Exploration** | A request to produce one or more variations for a scope, together with the resulting variations. |
| **Design brief** | The designer's objective and constraints for an exploration or refinement. |
| **Exploration constraints** | Structured limits on what may change, such as layout, density or the number of variations. |
| **Variation** | An identifiable alternative implementation of a scope, derived from a recorded baseline. |
| **Baseline** | The exact implementation version from which a variation was created. |
| **Variation workspace** | The isolated working copy in which a variation is implemented. |
| **Revision** | One automatically saved step in the history of a variation or of the design line. |
| **Refinement** | A change to an existing variation. It updates the same variation and saves a new revision. |
| **Direct edit** | A change made straight to the current design without creating a variation. It saves a new revision on the design line. |
| **Duplicate** | A new variation copied from an existing variation. |
| **Parent variation** | The variation from which a duplicate was copied. |
| **Undo** | Returning a variation or the design line to an earlier revision. |
| **Variation branch** | The connection on the canvas from a node or parent variation to a variation. This is a visual relationship and is distinct from a Git branch. |
| **Change set** | The source changes that make up a variation relative to its baseline. |
| **Scope boundary** | The files and regions a variation is expected to change. |
| **Decision record** | The retained history of an exploration, its variations and the outcome. |

### 6.1 Variation lifecycle

| Status | Meaning |
|---|---|
| **Building** | The agent is implementing the variation or its preview is being produced. |
| **Candidate** | Available for review. |
| **Failed** | Implementation or preview failed. The reason is shown. |
| **Preferred** | Chosen by the designer and awaiting or undergoing integration. |
| **Integrated** | Successfully incorporated into the current design. |
| **Rejected** | Not chosen. |
| **Archived** | Removed from the canvas and retained for later preview or restore. Unlike a discarded variation, it is kept after a restart. |
| **Discarded** | Removed from view. It can be restored until its workspace is cleaned up, and the decision record remains afterwards. |

**Selection** is the designer's act of choosing a variation as preferred. **Integration** is the technical step that incorporates it into the current design. A selected variation becomes the current design only after integration succeeds.

The designer experiences selection and integration as a single **choose** action. The interface shows only four visible states: building, ready, chosen and failed.

## 7. Agent integration

| Term | Definition |
|---|---|
| **Agent contract** | The documented operations, data and rules through which any coding agent works with the cockpit. |
| **Agent operation** | One structured action in the agent contract, with defined inputs, outputs and failure behaviour. |
| **Cockpit-driven mode** | The cockpit launches and drives a coding agent from its chat panel. |
| **External mode** | The designer works in their own coding agent, which uses the same agent contract. |
| **Agent adapter** | The connector that lets the cockpit drive a particular coding agent. |
| **Design request** | A scoped instruction sent to the agent, including the scope, the brief and any constraints. |
| **Agent report** | The agent's summary of what it changed, what it verified and any limitations. |

## 8. Platform

| Term | Definition |
|---|---|
| **Framework adapter** | The part of the package that understands a particular application framework's routes, components and runtime. |
| **Project configuration** | Settings that describe how the cockpit works with a host project. |
| **Cockpit state** | The persisted architecture model, variations, explorations and decision records for a host project. |
