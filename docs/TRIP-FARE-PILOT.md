# Trip fare and booking handoff pilot

Start with the Phantip office in Surat Thani town → Seatran Donsak Pier bus leg.
The airport van leg is **not** mapped to this product: its current seller link
lists more than one pier, so show a separate check-the-drop-off notice. Keep
the existing BusX through-ticket to Khao Sok unchanged.

## Default behavior

The app does not buy tickets or request passenger identity, payment, location,
or chat data. The dated check sends a fixed route ID, local travel date and party
size. With no approved supplier configured the API returns an explicit unknown
fare and an ordinary seller link. Users confirm the date, passengers, actual
stops and final price on the seller website. No quote, including a checked
quote, silently updates the trip budget or implies a confirmed booking.

## Activate only after verified permission

Affiliate links and a price API are separate approvals. Confirm allowed routes
and environments, display and caching terms, permitted link parameters,
booking-flow identifiers, and credentials through the authorized provider
channel. Do not scrape web pages to populate live fares. Keep credentials out
of chat, Git and frontend builds. Reconcile the provider's pickup/drop-off
IDs and service type against the pilot route; confirm that a date-specific
result includes mandatory fees and is a total for the whole party in THB.

Wire an approved adapter server-side by passing it to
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
as `approved.affiliateUrl`. The handoff flags sponsored links and displays
a commission disclosure. Do not interpret a dashboard sign-in as API access.
