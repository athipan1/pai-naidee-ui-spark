# Phase 9A/B pilot — Dynamic schedule replanning

This branch starts from main, not the unmerged Phase 8A pilot. It is a bounded frontend schedule revision, not a completed Phase 9 or live safety system.

## Behavior
- In the latest active itinerary select a Thai-local trip date, affected day, visit, and user-reported event. Closure, rain, budget and preference events propose skipping that visit; a delay proposes shifting the selected and subsequent visits by 1–180 minutes.
- The existing time optimizer provides the original schedule. The proposal is pure and is revalidated at apply time. Completed/in-progress visits are protected by Thai-local time; user-marked bookings/completed activities are also protected. Days other than the affected one stay intact. Delays must fit the day, lunch and sourced opening windows. Removing an intermediate visit requires a previously verified directed connecting road and sufficient time; first-stop replacement needs origin evidence and is refused. Unknown travel does not become zero.
- Apply and undo are explicit. A single revision is kept in component state, with a skipped-stop label. Undo does not imply a closure or risk has cleared. No added external API calls or provider fees, database changes, purchases, or tracking.
- Map, catalogue, saved itinerary and full-trip ledger remain original, clearly disclosed in the revised schedule. No assumed refunds or freed budget. Revisions are not persisted or applied to historic chat cards.

## Remaining release gates
- Phase 8A approval/deployment, reviewed-condition adapter with freshness, scope and deduplication; real traffic and transport disruptions require verified data sources. Never infer safety from weather or no notice.
- Server-authoritative revised itinerary and state/revision contract, protected activity and payment state, verified alternatives from catalogue, road/time/fee validation, budget ledger reconciliation, multi-event processing, consistent map and save/restore. No claims of live booking or cost savings.
- Browser integration and mobile E2E for the new UI, full CI and Preview review, production smoke after separately approved merge. Unit tests exercise the pure proposal only. No Production changes.
