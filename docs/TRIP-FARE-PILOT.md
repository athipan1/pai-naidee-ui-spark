# Trip fare and booking handoff pilot

Start with the Phantip office in Surat Thani town → Seatran Donsak Pier bus leg.
The airport van leg is **not** mapped to this product: its current seller link
lists more than one pier, so show a separate check-the-drop-off notice. Keep
the existing BusX through-ticket to Khao Sok unchanged.

## Default behavior

Phase 3.5.8 keeps the route card and its ordinary seller link unchanged.
Opening a route does not contact a fare supplier. After selection, the outbound
budget editor and the return card can compare two user-checked prices per leg.
Each row uses either a group total or a per-person amount for both entries.
The lower price wins per leg. Confirm that tickets can be combined, include fees
and cover the correct service. Use zero only for an included or free leg.
Changing a date clears the affected prices. The Thai travel dates must be in
order and within 180 days. An explicit action replaces the corresponding expense.
The applied total is a planning amount, never a reservation.

The comparison calls the same-origin fare-check handler only for the exact town
bus to Seatran (1–8 passengers). For a connecting bus, enter its own departure
date. The handler returns unavailable until an authorized provider is supplied.
Tests use synthetic responses. No private credentials, booking or payment data
are collected. The UI uses the ordinary seller links only.

Published examples are informational. See src/shared/transport/fareComparison.ts
for the review cutoff and route checks. They never fill a verified fare.
Review the [ThaiRoute coach listings](https://booking.thairoute.com/bus/bangkok/surat-thani/6119),
[BH Rayong](https://booking.bh-rayong.com/bus/rayong-bus-terminal-2/suvarnabhumi-airport-bus-stop-bh-rayong-gate-5/35953),
[BusX through ticket](https://booking.busx.com/bus/bangkok-bus-terminal-southern-sai-tai-mai/khao-sok-national-park-bus-stop-pavilion-at-the-entrance/718429)
and [Phuket Smart Bus](https://www.phuketsmartbus.com/timetable/) before refreshing them.
Do not extend an old example by changing its timestamp alone.

## Activate only after verified permission

Affiliate links and a price API are separate approvals. Confirm allowed routes
and environments, display and caching terms, permitted link parameters,
booking-flow identifiers, and credentials through the authorized provider
channel. Do not scrape web pages to populate live fares. Keep credentials out
of chat, Git and frontend builds. Reconcile the provider's pickup/drop-off
IDs and service type against the pilot route; confirm that a date-specific
result includes mandatory fees and is a total for the whole party in THB.

After verifying permission and testing sandbox data, use the existing form for the exact approved route only. Wire the approved adapter by passing it to
`registerTripFareRoute(app, { rateLimit, approved })`. No real supplier adapter
is installed by this PR. The test adapter contract returns `from`, `to`,
`mode`, `date`, `travelers`, `totalSatang`, `currency`,
`includesAllMandatoryFees`, `checkedAt` and `expiresAt` from an exact
supplier match. Respect cancellation and avoid logs containing credentials or
supplier responses. Test in sandbox first; no valid quote means seller-only
fallback. The app also stops displaying prices at the earlier of supplier
expiry or ten minutes from verification; use a shorter deadline if required.

If only affiliate access has been approved, use the dashboard-generated link
for this exact route without attaching identity, dates, party size or budget.
Check its destination and permitted tracking parameters before supplying it
as `approved.affiliateUrl` in the reserved handler or wiring it into the
seller-only card. Display a commission disclosure and mark any tracked link
as sponsored even if fare checking remains unavailable. A dashboard sign-in
is not API access.
