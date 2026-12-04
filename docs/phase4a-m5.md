# Phase 4A Milestone 5 — tablet / desktop arrangements

## Arrangement and preservation contract

This is an arrangement layer, not a rendering or timeline-engine replacement.
The existing Browser and complete conditional Inspector remain the source of
every creative control. No catalog, file format, renderer or export assertions
are removed or changed.

| Surface | Arrangement |
|---|---|
| Phone below 700px | Existing M4 composition / transport / timeline / contextual tools and exclusive sheets |
| Portrait tablet, 700–899px | Composition above a full-width, resizable Browser or Inspector work shelf |
| Landscape tablet, 900–1199px | Composition with one resizable side dock; Browser / Inspector switches stay exclusive |
| Desktop, 1200px+ | Independent Browser and Inspector docks; center preview and full-width timeline |

Browser / Inspector switches and close controls collapse and restore panels.
Real pointer-captured dividers resize the Browser, Inspector and timeline using
mouse, touch or pen pointer events. Arrow keys move 8px, Shift+arrow 32px;
Home / End choose bounds. Escape / pointercancel restore the starting size.
Vertical bounds reserve composition space; panels scroll internally rather
than covering contextual actions on smaller laptops.

## Optional presets

- **Essentials:** Browser open, Inspector collapsed, compact timeline.
- **Studio:** both desktop docks, landscape/portrait tablet Browser, larger timeline.
- **Motion:** Inspector open, Browser collapsed, wider properties and taller timeline.

Presets never restrict functions. All Browser tabs, Add kinds, Inspector
families, masks, effects, audio, graph, text animation, nested compositions,
Boolean/group operations, file actions and export remain available through
the same handlers in every preset. Motion's Graph editor action scrolls to the
existing interactive graph; it does not claim a new animation engine.

Preset choice and per-preset/per-layout panel dimensions persist in localStorage
under `flint-workspace-arrangement-v1`. Reset sizes restores the active preset's
dimensions. Manual panel open/closed overrides are session-local; reselecting
another preset/reopening applies its arrangement. Preferences do not enter v1
documents or undo history. Invalid/unavailable storage must not block editing.

Workspace shortcuts: Ctrl+Alt+1/2/3 select Essentials/Studio/Motion;
Ctrl+Alt+B/I toggle Browser/Inspector. They ignore editable fields and repeat
events. Existing editor, frame-step, keyboard trim and diagnostics paths remain.

## Context and input

The larger-screen contextual strip exposes real Import, selected Properties,
Split, Keyframes and Graph editor actions, plus Fullscreen and view-only Fit
after zoom. Disabled selection actions are explicit. All presets can reach
advanced tools; these shortcuts do not substitute for the original Inspector.

M4's touch intent is reused for tablet timeline selection, pan, pinch,
long press, selected-clip move, tail trim and transition editing. It intercepts
touch only; legacy mouse/pen precision handlers remain. Preview touch pinch/pan
is view-only, with Fit; it yields to mask/Trace and camera-guide controls.
Decoded-source image/video samples and real audio waveforms remain.

## Validation and boundaries

`tests/e2e/arrangements.spec.ts` covers four tablet/laptop sizes, pointer and
keyboard resizing, cancellation, bounds, persistence through Home/reopen,
all three presets, existing creative families, graph access, keyframes,
undo/redo, Save/Export, orientation/phone transitions and emulated tablet touch.
Run this with the existing mobile, shell and foundation contracts and the full
suite. Numerical results and real proof are in the PR's milestone report.

No free-form floating-panel docking, arbitrary panel reordering, external OS
windows, new color/masking/audio engine, automatic quality, deep timeline
virtualization or temporal retiming fix is claimed. Existing graph semantics
and its legacy drag/history behavior are unchanged. Tail-only trim and legacy
global-lock/retiming limitations remain. Dense legacy property controls are
preserved, not represented as an exhaustive accessibility overhaul.

Physical Android 14, stylus hardware, Windows laptop runtime/copy, Vercel,
Safari/Firefox/iOS, physical GPU, software keyboard, screen reader and sustained
performance/audio synchronization remain untested. Browser touch is emulation;
software WebGL validation is not a physical-GPU benchmark. Three known engine
acceptance failures remain visible with unchanged assertions.

## Governing directive (§9–§11, verbatim)

**9. Tablet Editing Workspace**
Create a tablet-specific layout rather than simply stretching the mobile interface.
Support:
- Larger composition preview
- Expandable media browser
- Collapsible properties inspector
- Resizable timeline
- Portrait and landscape orientations
- Touch input
- Stylus input where relevant
- External keyboard and mouse
- Keyboard shortcuts
- Multitouch gestures
The tablet experience should feel like a dedicated creative workstation.

**10. Desktop Editing Workspace**
Implement a professional desktop arrangement with:
- Media and asset browser
- Composition viewport
- Properties inspector
- Multitrack timeline
- Contextual toolbar
- Menu system
- Resizable panels
- Collapsible panels
- Keyboard shortcuts
- Mouse-based precision editing
Support dockable panels and customizable workspace arrangements where practical.
Ensure the application remains usable on smaller laptop displays.
Do not require unnecessarily high screen resolutions.

**11. Workspace Presets**
Introduce three optional workspace arrangements:
**Essentials** — Optimized for everyday editing: Importing media, Trimming, Splitting, Text, Music, Filters, Transitions
**Studio** — Optimized for professional editing: Multitrack projects, Advanced effects, Color grading, Masking, Audio mixing, Detailed properties
**Motion** — Optimized for animation and compositing: Keyframes, Animation curves, Graph editor, Transform properties, Animated typography, Layer-based compositing
These are workspace arrangements, not restrictive editing modes.
All implemented features must remain accessible regardless of the selected workspace.
Do not remove professional capabilities to simplify the beginner experience.

