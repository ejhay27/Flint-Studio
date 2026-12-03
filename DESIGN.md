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

- **Below 700px:** composition/preview/timeline remain the main surface. Browser and Inspector are exclusive side drawers with focus containment, Escape/close dismissal, opener focus restoration and inert background editing controls.
- **700–1199px:** one 280px dock at a time; switching Browser/Inspector never compresses the preview between two panels.
- **1200px and wider:** independent 264px Browser and 288px Inspector docks.
- Resize reconciles panel defaults at shell boundaries without replacing composition state. This is not workspace preset persistence.
- Preview uses the composition's aspect ratio and available container size. Long toolbars scroll within their own region; the page does not become the scrolling canvas.

## Preservation and scope

Browser retains Project/Effects/Fonts/Transitions/Assets. Inspector contents and every editing handler stay in place. Floating reopen buttons and phone Media/Edit actions map to persistent named switches. Phone Add maps to the existing timeline Add element; duplicate mobile Play maps to the existing transport. Open/Save remain direct on larger screens and available through the now-functional File actions disclosure on all screens. Diagnostics gains a real menu path; its existing shortcut remains.

Removed only nonfunctional furniture: permanent wordmark, unconditional SAVED badge and Fit preview button with no handler. Actual fit behavior is now container/aspect-ratio based. This does not introduce independent preview zoom/pan.

Home, bottom-sheet editing, tablet/desktop workspace presets, panel resizing/docking, timeline reconstruction and advanced rendering fixes remain later milestones. Known inert lock/snap and Trace limitations remain documented rather than silently presented as fixed.
