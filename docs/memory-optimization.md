# Resource lifecycle and memory budgets

This upgrade fixes transient CanvasTexture disposal, reuses cached text extrusion
geometry before regenerating it, and uses byte-bounded LRU caches for text
textures (48 MiB estimated), mask textures (48 MiB estimated), text geometry
(24 MiB estimated), and decoded audio (64 MiB). GPU estimates count texture
pixels, optional mipmaps and geometry attribute buffers, not driver overhead
or CPU copies. These are retained-cache limits, not total-process memory limits.
Render-pass eviction is deferred until scene users finish; active-frame allocations
can temporarily exceed budgets. Text raster dimensions are bounded to 4096.
Animated masks include playhead and composition dimensions in their cache key.
Video providers are explicitly disposed with their media elements. Export
snapshot and encoding canvas backing stores are cleared promptly.

Diagnostics report estimated bytes for the four caches. Unit tests cover LRU
order, resource disposal, deferred trimming, oversized resources and raster caps.
Sustained workload/GPU profiling, total process RSS, large-project/4K export,
native device validation, full audio mix and compressed export memory usage
remain outstanding. No measured memory or FPS improvement is claimed.
