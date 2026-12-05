# Flint mobile UI polish

The visual direction is a compact graphite editing environment with a warm
neutral accent, not a branded dashboard. The project library uses real
composition thumbnails, a two-column phone grid (single column below 350px),
and readable project metadata. New projects support portrait, landscape and
square presets, with custom dimensions and frame rate still editable.

Editor changes: clearer save-state indicator, larger touch controls, more
legible inspector hierarchy, rounded bottom sheets, consistent timeline clip
styling, preview zoom and quality status, real import button and import
feedback, dismissible longer-lived error notifications. Export groups the
existing actions into video, frame/audio and project files; native MP4 remains
explicitly experimental. Existing edit history, renderer, export settings and
file formats remain unchanged by this UI pass. No logo on the home screen,
decorative gradients, new font download, or additional UI dependency.

Regression coverage adds portrait preset and export dialog navigation. The
new styling and UI flow have not been verified in a built APK or visually
reviewed on physical devices. The media-import crash hotfix remains a release
blocker pending device verification. The latest CI run must validate both
changes before alpha distribution.
