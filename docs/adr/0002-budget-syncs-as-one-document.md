---
status: deprecated
---

# The budget syncs as one document with a revision check

The phone app and the web app share one budget. Everything on screen is derived from a single `BudgetData` document, and the only user edits on one device at a time, so we sync that whole document rather than merging individual expenses, goals or snapshots. The server keeps one copy per user with a revision number, and a save is accepted only if it was made from the latest revision. A refused save is never merged or silently overwritten: the user chooses which copy to keep. The phone keeps a full local copy and works offline; the web app works online only.

## Considered Options

- **Merging individual records** (per-expense rows, or a merging library such as a CRDT): this would let two devices edit offline at the same time, but it adds a lot of machinery for something that doesn't happen, and every derived number would depend on how the merge resolved conflicts.

## Consequences

- Data that only the web app uses, such as tags, is kept outside the document, keyed by expense id. That way a phone that doesn't know about it can never wipe it by saving the whole document. Tags on deleted expenses are ignored.
- A phone that stays offline while the web app saves will get a conflict prompt when it comes back online, and one side's changes are lost by the user's choice.
- If the document gets too large to send on every save, or two people start sharing a budget, this decision has to be revisited.

## Deprecated

The web app was dropped on 2026-12-27, so there is nothing to sync and no server. The phone is the only copy; the user backs it up by exporting a JSON file and restores it by importing one. If a second device is ever added, start again from this ADR.
