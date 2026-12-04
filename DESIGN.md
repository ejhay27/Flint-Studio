# Flint workspace design foundation

## Surface and operating order

This is a repeatedly operated creative app, not a landing page or dashboard. Content owns the color; chrome supports the loop: identify composition → browse/select → inspect/adjust → preview → timeline → save/export.

## Direction

Focused, quiet, cinematic. Considered three directions: high-contrast industrial instrumentation; soft consumer editing; restrained charcoal editing bay. Choose the editing bay: the industrial version overemphasizes chrome; the soft version wastes working area.

Reference principles, not copied screens: DaVinci-style separation of creative workspaces, Final Cut-style preview priority, and native HIG-style explicit control states. These are directional references named in the directive and established interaction principles, not claims of a fresh live-site/pixel audit. Deliberate deviation: no permanent workspace identity block or mode branding; persistent named panel switches replace floating reopen icons.

## Quantified system

`src/shell.css` owns shared chrome; media/output colors remain owned by the rendering engine.

| Role | Token/value |
|---|---|
| Canvas / base / panel | `--surface-canvas #111315` / `--surface-base #191c1f` / `--surface-panel #202428` |
| Control / hover / selected | `#2a2f34` / `#363d43` / `#41494f` |
| Text / secondary / muted | `#eceeec` / `#bcc3c7` / `#a0a9af` |
| Action / action ink / focus | `#ded2b7` / `#24211c` / `#efd9a9` |
| Font | Platform system sans; no font/network dependency |
| UI scale | 11px labels, 12px controls, 13px composition title; tabular timecodes |
| Rhythm | 4px base, 8/12/16px padding; 2px controls, square timeline clips |
| Separation | Surface shifts; quiet structural dividers; no outlined rounded cards |
| State changes | 120ms color/fill; reduced motion disables transitions/animations |
| Hit targets | 32px pointer chrome; 44px primary phone chrome; dense property/timeline exceptions remain |

Value contrast carries hierarchy; warm-neutral action/focus is reserved for controls, not decoration. No glow, glass, gradients, hero copy, promotional imagery, large cards or workspace wordmark.

## Responsive shell contracts

- **Below 700px:** composition/preview/timeline remain the main surface. Browser and Inspector are exclusive expandable bottom sheets (Milestone 4) with focus containment, Escape/close dismissal, opener focus restoration and inert background editing controls.
- **700–1199px:** one 280px dock at a time; switching Browser/Inspector never compresses the preview between two panels.
- **1200px and wider:** independent 264px Browser and 288px Inspector docks.
- Resize reconciles panel defaults at shell boundaries without replacing composition state. This is not workspace preset persistence.
- Preview uses the composition's aspect ratio and available container size. Long toolbars scroll within their own region; the page does not become the scrolling canvas.

## Preservation and scope

Browser retains Project/Effects/Fonts/Transitions/Assets. Inspector contents and every editing handler stay in place. Floating reopen buttons and phone Media/Edit actions map to persistent named switches. Phone Add maps to the existing timeline Add element; duplicate mobile Play maps to the existing transport. Open/Save remain direct on larger screens and available through the now-functional File actions disclosure on all screens. Diagnostics gains a real menu path; its existing shortcut remains.

Removed only nonfunctional furniture: permanent wordmark, unconditional SAVED badge and Fit preview button with no handler. Actual fit behavior is now container/aspect-ratio based. Milestone 4 adds view-only phone preview zoom/pan without changing composition/export dimensions.

Phone bottom-sheet editing is implemented in Milestone 4. Tablet/desktop workspace presets, free-form panel resizing/docking, deep timeline reconstruction and advanced rendering fixes remain later milestones. Known inert lock/snap and Trace limitations remain documented rather than silently presented as fixed.


## Home / local library (Milestone 3)

Operating order: identify the local library → create/import → scan real previews and dates → search/sort → open → edit → return safely. Rename/duplicate/delete are per-item actions; deletion requires a named modal confirmation. Settings change new-composition defaults only.

Continue the editing-bay direction rather than introducing a dashboard, sidebar, hero or brand block. Native HIG-style library/action separation supplies orientation; Final Cut-style content-first browsing supplies density. Deliberate deviation: the app opens at the local library, never at a welcome/marketing screen or an unexplained autosave. No newly browsed reference screenshots or borrowed branded assets.

Home uses existing charcoal/type/action tokens:20px title,14px item/section names,13px controls,12px metadata,4px rhythm,20px phone margins,24px column gaps. One phone column, two portrait-tablet columns and fluid wider grids. Previews are actual last-rendered app frames (max320px JPEG), not illustrations or generic thumbnail art. Missing/not-yet-decoded frames remain explicitly unavailable. Image/video readiness invalidates the existing preview once, so thumbnails do not freeze on an undecoded black texture.

Primary phone actions, menu targets and form fields have44px hit areas. Native modal focus containment is paired with explicit opener restoration and StrictMode-safe close handling. Status names the boundary: Unsaved changes / Saving locally / Saved locally / Not saved. A local commit is not a portable media package or cloud backup.


## Phone workspace (Milestone 4)

Operating order is back/name/history/export/overflow → local-save and media state →
composition → single frame-step/play transport → multitrack timeline → contextual
bottom tools. Continue the charcoal editing-bay system; no new palette, font,
identity block or decorative component family.

Phone layout candidates considered: compressed side docks; full-screen tool pages;
preview-preserving bottom sheets. Choose the last: it preserves spatial orientation
and the complete existing Inspector rather than building a reduced subset. Native
HIG-style touch/focus states and Final Cut-style preview priority remain the
reference principles, not copied screens or claims of a new live-site audit.

`mobile.css` owns phone-only overrides: 44px primary hit targets; 52px clip rows and
bottom controls; 72px track headers; 68dvh sheets expandable to 88dvh; 4/8/12px
spacing; existing neutral surfaces, square clips and Lucide icons. Horizontal tool
rows scroll deliberately. Three transport actions remain visible; Start/End and
key/clip navigation move to Timeline tools.

`mobileWorkspace.tsx` separates gesture intent from rendering. Preview pinch/pan
is view-only. Timeline pan/pinch/cancel does not edit; a move/tail trim/transition
resize commits once on release. Touch-release activation is de-duplicated against
native compatibility clicks, including clicks retargeted behind a newly opened
sheet. Original mouse, native field and keyboard paths remain.

See `docs/phase4a-m4.md` for the preservation map and explicit tail-trim, global
lock, retiming, thumbnail and physical-device limits. M5 owns tablet/laptop
arrangements and presets; M6 owns deep timeline work.
