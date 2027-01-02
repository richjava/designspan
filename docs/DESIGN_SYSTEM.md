# Design System: Designspan

**Document:** `DESIGN_SYSTEM.md`\
**Status:** Draft for review\
**Version:** 0.2\
**Date:** 30 December 2026\
**Related documents:** `UX_AND_INTERACTION.md`, `TECHNICAL_ARCHITECTURE.md`, `PRODUCT_REQUIREMENTS.md`, `MVP_SCOPE.md`

------------------------------------------------------------------------

## 1. Purpose

This document defines the design system of the cockpit interface itself. It is separate from the design system of the host project. The cockpit's styles never reach the host application, and the host application's styles never reach the cockpit.

The design system is built before the cockpit screens, and every screen is assembled from it.

## 2. Direction

The cockpit should feel like a professional design tool, in the spirit of Figma.

- **Content first.** The interface is quiet and neutral so the previews stand out.
- **Compact.** Controls are dense and sized for a desktop tool used with a mouse and keyboard.
- **Precise.** Spacing, alignment and type follow a small, fixed scale.
- **Restrained colour.** One accent marks selection and the primary action.
- **Polished motion.** Transitions are quick and purposeful. The building animation is the one expressive moment.

Figma is a reference for character and density. The cockpit has its own identity and does not copy Figma's assets or branding.

## 3. Foundation

| Layer | Choice |
|---|---|
| Behaviour and accessibility | UI SDK (`@ui-sdk/react` and `@ui-sdk/core`) |
| Styling | Tailwind CSS |
| Tokens | CSS custom properties |
| Components | Owned source in this repository, in the style of shadcn/ui |
| Icons | Lucide |
| Typeface | Inter, with a monospace face for code |

UI SDK supplies keyboard handling, focus, selection, popups and ARIA. It renders no styles of its own, so the visual design is entirely ours.

shadcn/ui components are not installed alongside UI SDK. The cockpit follows shadcn's approach of keeping component source in the repository, with UI SDK as the single behaviour layer.

UI SDK is in beta. Its version is pinned, and cockpit screens import only our own wrapped components, so changes in UI SDK are absorbed in one place.

## 4. Tokens

All visual values come from tokens. Components do not use raw colour or spacing values.

### 4.1 Colour

Colours are semantic and defined for both light and dark themes using `light-dark()`. The cockpit follows the system theme, and the user can override it.

| Token | Use |
|---|---|
| `canvas` | Background behind the visual tree |
| `surface` | Panels, top bar and cards |
| `surface-raised` | Menus, popovers and dialogs |
| `surface-hover` | Hovered rows and controls |
| `border` | Dividers and panel edges |
| `border-strong` | Edges of controls |
| `text` | Primary text |
| `text-muted` | Secondary text and hints |
| `accent` | Coral from the logo. Selection, focus and the primary action. Light theme uses a darker shade so text and focus rings meet contrast |
| `accent-subtle` | Selected row background |
| `on-accent` | Text on the accent |
| `success`, `warning`, `danger` | Status |
| `variation` | Distinguishes variation cards and their connections |
| `building` | The building animation |

UI SDK's `--ui-*` tokens are mapped onto these, so its default styles match.

### 4.2 Typography

| Role | Size | Weight |
|---|---|---|
| Caption | 11px | Regular |
| Body | 12px | Regular |
| Label | 12px | Medium |
| Title | 13px | Semibold |
| Heading | 16px | Semibold |

### 4.3 Spacing and size

- Spacing uses a 4px unit.
- Controls are 28px high. Compact controls are 24px.
- Outline rows are 28px high.
- The top bar is 44px high.

### 4.4 Shape and elevation

- Radii are 4px for controls, 8px for cards and popovers, and 12px for dialogs.
- Borders are 1px.
- Shadows are reserved for floating surfaces.

### 4.5 Motion

| Token | Duration | Use |
|---|---|---|
| `fast` | 100ms | Hover and press |
| `base` | 160ms | Menus, popovers and panels |
| `slow` | 280ms | Canvas layout changes and reveals |

All motion respects the reduced-motion setting.

## 5. Components

### 5.1 Primitives

Wrapped UI SDK components used across the cockpit:

Button, IconButton, Input, Textarea, Select, Switch, Checkbox, SegmentedControl, Tabs, Menu, Popover, Tooltip, Dialog, Toast, Tree, ResizablePanels, ScrollArea, Toolbar, Combobox, Separator, Badge, Kbd, Collapsible and Table. A labelled Menu or Popover trigger shows a chevron, and the chevron turns when the popup is open. An icon-only Menu trigger has no chevron. `OverflowLine` keeps content on one line and, when it would wrap, adds a chevron to expand it.

### 5.2 Cockpit components

| Component | Purpose |
|---|---|
| `AppShell` | Top bar and the three resizable areas. Navigator and Chat can collapse to a narrow rail and expand again. Navigator keeps refresh and collapse on the right of its header. Chat keeps collapse on the left of its header. The top bar shows the Designspan logo beside the project name, an App / Design system / Site switch that is restored after a refresh, Commit with a tick after undo and redo, Saving, Updating previews or Saved, and hides the logo when the layout is too narrow. On Site, the canvas is the running site, and the selected node is outlined on that page. The browser tab icon is the logogram from the left of the logo. Navigator, Canvas and Chat scroll inside their panes. The cockpit page itself does not scroll |
| `DesignSystemCanvas` | Nested labelled containers for Foundations and Component library. Foundations use Table for token names and values, with colour swatches and type, spacing, corner and motion specimens. A type specimen sits under its token name and value. A type-size specimen uses that token's size, with a line height that keeps the sample inside its row. Iconography has Tokens and Icons. Icons shows the actual icon images in the cockpit text colour so they stay visible in both themes, and a size table when sizes differ. Library containers show host component specimens. Unused library components show an Unused badge. A selected container has a 2px accent outline. A container being built uses BuildingEffect treatment: shimmer, glow and a Building badge. Empty containers stay visible. Clicking unoccupied space in a container selects it. Choosing a container in Navigator scrolls that container into view, leaving 5px above it so the selection outline stays visible. A selected library component shows **Enlarge**. Hovering another library component shows **Enlarge** on that card only |
| `NodeCard` | A node on the canvas. Other usages of a selected shared component use an accent border. An uncertain relationship uses a warning badge. The card name includes path and status. The expand control sits above the connector lines. The selected card shows **Enlarge**. Hovering a card shows **Enlarge** on that card only |
| `VariationCard` | A variation on the canvas. A design-system change uses a warning badge. A secondary state uses a badge. The card name includes path and status. Ready cards can be archived. **Choose** is a regular hugging button. The action row includes Enlarge |
| `TreeEdge` | Connections between cards |
| `PreviewImage` | A capture with loading, stale and unavailable states. Page and layout captures fit inside the card. Component captures scale down to fit. Canvas zoom can enlarge the card so the capture can be inspected more closely |
| `BuildingEffect` | Shimmer, border glow and sketch outline for a card that is being built |
| `OutlineSearch` | Search that jumps to a node or design-system container by name or path |
| `OutlineTree` | The navigation outline. On App and Site it lists the architecture. On Design system it lists design-system containers. Row names include working, uncertain, unavailable, unused and variation status. Status badges sit inside the row, aligned to the right |
| `SiteCanvas` | The running design-line site in the canvas. It fills the canvas under the header, starts at `/`, and reloads when the design-line revision moves. A page chosen in Navigator opens that route. The selected architecture node is outlined on the live page with a 1px accent line that does not shift the layout. A failure states the reason and offers Retry |
| `ScopePath` | The current scope above the chat input |
| `ChatPanel`, `ChatMessage`, `Composer` | The conversation, including other usages of a shared component, Confirm or Hide for an uncertain node, queued requests, collapsed past explorations and revision history for the selected node, a notice when an external agent is working, the files a selected variation changes in the design system, **Show 3 options** with a tooltip that says whether it uses the typed request, asks for alternatives of the current scope, or asks the designer to select a page or component first, **Constraints** with a chevron and a tooltip for layout, density, what may change and the number of options, and **State** named by the current choice, showing **Default state** or a secondary state, with a chevron and a tooltip for that choice. Those controls appear on App. Design system and Site keep the request field, Send and Stop. With nothing selected and an empty input, those two controls stay unavailable and ask the designer to select a page or component first. A long list of other usages starts collapsed on one line |
| `Collapsible` | A one-line disclosure with a count, used for past explorations and history. Open panels scroll inside a shared area at most 16rem tall |
| `OverflowLine` | Keeps a block of content on one line. When the content would wrap, it starts collapsed and a chevron expands it. The open list scrolls at most 16rem tall |
| `DecisionHistory` | Past explorations on the selected node, including other usages of a shared component, with outcome, report and capture. Starts collapsed |
| `RevisionHistory` | Revisions of the selected node, design-system container or variation, or of the design line when nothing is selected, with preview and restore, archived variations that can be previewed, restored or discarded, and discarded variations that can still be restored. A node's list includes its descendants and shared usages. Starts collapsed, including archived and discarded variations |
| `PreviewOverlay` | The enlarged live preview over the canvas, with isolated, parent and page context, and Desktop, Tablet and Mobile viewports. The viewport size is shown. **Source** has a code icon, shows the project file path on hover, and opens the selected node's source file. An enlarged variation shows **Choose**. Navigator and Chat stay visible. A history capture opens as a still image |
| `ApplyDialog` | Questions and problems that come up while committing. A hook failure lists the errors and offers **Fix errors** when chat is available |
| `ShortcutSheet` | Keyboard shortcuts, opened from the top bar or `?`, with `Kbd` for each key |
| `ThemeSwitch` | Compact theme menu opened from a ghost icon button that matches Keyboard shortcuts, with System, Light and Dark |
| `DeveloperPanel` | Developer details, closed by default. Opens as an overlay that can be resized from the top edge. On a wide layout it shows Logs, Changes and Branches. Hovering an earlier log entry shows Restore |
| `StatusDot` | Save and preview status |

### 5.3 Rules

- Screens use components from the design system. A new pattern is added to the design system first.
- Each component defines its default, hover, focus, active, selected and disabled states.
- Selection is shown by a clear fill or outline, never by a faint tint alone.
- Icon-only buttons have an accessible name and a tooltip.
- A labelled button can take a tooltip when the action needs a short hint.
- A control that opens a menu or popover shows a chevron beside its label.
- `Button` has primary, secondary, ghost, danger and variation styles, and compact pill and badge sizes for controls on canvas cards.

## 6. Canvas styling

- The canvas background is a flat neutral with a subtle dot grid.
- Node cards have a surface background, a 1px border and the node name above the preview. The preview shows the whole capture.
- The selected card has a 2px accent outline.
- Other visible usages of a selected shared component have a 1px accent border.
- Variation cards and their connections use the `variation` colour, with dashed connections.
- Connections between nodes are thin neutral lines.

## 7. Accessibility

- Text contrast is at least 4.5:1, and control edges and focus indicators at least 3:1.
- Every interactive element is reachable by keyboard and shows a visible focus ring.
- Status is never conveyed by colour alone.
- Landmarks and skip links name Navigator, Canvas and Chat, and Developer details while that panel is open.
- Keyboard shortcuts are listed in a named dialog opened from the top bar or `?`.
- Node search is a named combobox in the outline, focused by Cmd/Ctrl+K.
- Canvas cards and outline rows include path and status in their accessible names.
- Chat updates are announced from a log.
- Contrast is checked in a real browser for both themes.

## 8. Code organisation

```
src/ui/
├── design-system/
│   ├── tokens.css
│   ├── primitives/
│   └── gallery/
├── components/
└── app/
```

The global stylesheet loads UI SDK's layer, then Tailwind, then UI SDK's default styles in the components layer, then our tokens.

## 9. Gallery

A development-only gallery page at `/gallery` on the UI dev server shows every token and every component in each of its states, in both themes. It is used to review the design system and to catch visual regressions.

## 10. Working with agents

Coding agents working on the cockpit UI use the UI SDK agent skill and follow this document. New tokens or components are added here when they are introduced.
