# Phase 4A Milestone 3 — Home / local library

Stacked on M2 f656592, branch feat/phase4a-m3-home. Review M1 and M2 first; do not merge this independently while those remain unmerged.

## Scope and preservation

Home is the default launch surface: create named compositions with settings, import .flint/v1 JSON, browse/reopen multiple local records, actual preview thumbnails, dates, search, sorting, rename, independent duplicate, confirmed delete, and defaults settings. No wordmark, marketing furniture or dummy controls.

Existing editor handlers, export formats, advanced metadata and M1/M2 contracts remain. Only the launch steps in root-route tests change; assertion thresholds and the three known engine failures are intact. Open/import creates a separate record and resets document history instead of replacing another saved record. Legacy single-autosave migration is idempotent and preserves its original record, including empty compositions. Deleting the migrated copy does not cause it to reappear.

The original v1 mask/nested/transition normalization is reused. Library autosave serializes the root while nested editing; navigation flushes pending transactions and refuses to discard concurrent new edits or a failed save. Source-ready preview invalidation repairs observed blank media thumbnails without modifying shader, effect or export algorithms.

## Storage and recovery contracts

- IndexedDB flint-library v1 owns library records and settings. UI commits are acknowledged on transaction completion, never merely on put(). Failed/unavailable storage remains visible and retryable. Writes are serialized; beforeunload guards a dirty draft.
- JPEG previews come from the actual rendered composition at the last edited view, max320px per side. Not-yet-decoded or tainted/unavailable captures do not invent an image.
- .flint files still reference external/session media; no portable archive, binary migration, cloud sync or automatic media embedding is claimed. Expired blob sources and absent source fields are checked on open; cached audio may recover locally. Remote/CORS reachability is not automatically diagnosed.
- Missing media can be relinked by type. The same source reference is updated in nested/duplicated layers without deleting timing, masks, keys, effects or trims. Relinking is undoable; audio replacement uses a new cache id. No-source recovery changes only the targeted layer.
- The local library belongs to this origin/browser profile. Clearing site data removes it. Multiple-tab conflict resolution and durable image/video asset storage remain future work; latest completed same-record writes win.

## Verification and limits

Home tests cover four-size layout/creation, CRUD, defaults, migration, actual autosave/reopen, thumbnail pixels after asynchronous decode, nested root preservation, invalid input, missing-media recovery/undo, quota failure/retry, blocked storage, keyboard focus and reduced motion. M1/M2 parity tests remain. Exact final results, commit, screenshots and remaining engine failures are in the PR body and the saved milestone report.

Physical Android14, Windows laptop copy, live Vercel, Safari/Firefox, assistive technology, physical GPU and sustained memory/performance have not been verified. Later Home conveniences (bulk actions/virtualization/cloud or portable archives) are not implied.
