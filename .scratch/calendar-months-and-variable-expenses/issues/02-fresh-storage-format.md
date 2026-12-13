# 02: Start the storage format fresh

**What to build:** The app stores its data, and dev backups, under new storage keys and ignores the old ones. Loading reads the current shape or falls back to defaults, with no legacy migration code. There is no real user data, so nothing needs carrying over.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Storage).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Budget data is saved and loaded under a new key; the old key is never read.
- [x] The dev backup uses a new key, so an old-format backup can't be restored.
- [x] The loader no longer converts biweekly line items, strips old period fields, falls back to the earliest expense for the tracking start, fills in missing goal shares or created-on dates, or builds a missing share history.
- [x] A fresh install starts with empty defaults; data saved by this version loads back unchanged after a reload (checked by hand on web).
- [x] CLAUDE.md no longer describes the removed legacy loading rules.
- [x] `npx tsc --noEmit` and `npx expo lint` pass.
