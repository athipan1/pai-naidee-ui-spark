# Phase 9 pilot — Dynamic schedule replanning

Based on main with Phase 1–7; Phase 8A (#448) is independently under review. The pilot is deliberately bounded; do not treat it as a completed nationwide safety or live travel system.

## Implemented
- Select a Thai-local trip date, affected day, visit, and event. Closure, rain, budget and preference events propose skipping a visit; delay shifts the selected and subsequent visits by 1–180 minutes.
- Preserve completed/in-progress visits, user-marked protected visits, and other days. Refuse missing directed connector evidence, changed origin without evidence, overlapping slots, and shifted visits without current sourced hours. Existing schedule optimizer is reused.
- Preview, explicitly apply, keep successive revisions, deduplicate identical event keys, and undo the most recent revision. Undo is not proof that a hazard has cleared.
- Synchronize revised stop list, map and catalogue references on the active plan. Explicit save uses the existing browser-local sanitized stop list; revised dates, exact times, locks, and history are session-only. The map does not claim revised road verification.
- Preserve original cost reservations and existing itemized expense inputs. No automatic cancellation, refund or cost savings; use the existing expense editor only for checked amounts.
- On demand, a Phase 8A adapter checks exact named/near-coordinate pilot sites and date, accepts only recent official whole-site closure evidence and provides a separate rain advisory. Stale/partial/mismatched/invalid notices or API outage are not treated as closure or proof of safety. No tracking or polling. The actual endpoint requires Phase 8A deployment. No new paid provider calls or database migrations.
- Added unit tests and a mobile browser fixture for locked visits, skip, reserved costs and undo.

## Outstanding full Phase 9 acceptance
- CI and preview must pass on final HEAD, then browser and production verification. Phase 8A must be accepted/deployed for live evidence checks.
- Catalogue-wide replacement discovery with verified directed route, opening and admission evidence; verified traffic and transit disruptions; event-source auto detection beyond the on-demand pilot.
- Server-authoritative revision contract, persistent date/time/lock/history restore, actual paid/committed/refunded expense reconciliation, and cross-device support if separately authorized.
- Explicit approval before Production deployment. No claims of production validation or live booking.
