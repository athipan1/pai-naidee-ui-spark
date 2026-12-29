# Adding public transport to the fallback planner

The API and the web app compile the same directional lines from `api/public-trip-lines.json`. A line with four ordered stops produces three adjacent links. The planner can chain those links without a separate record for every origin and destination.

## Add a line

1. Check the published catalogue IDs, province, operator, travel direction, boarding locations and source URL. Only add stops whose transfers are supported by the source. Use separate entries for the return service, even if it serves the same attractions.
2. Copy a similar line and assign a stable unique `id`. Set `mode`, `source`, `url`, and Thai and English titles and notes. The title prefixes combine with each pair of stop labels. A destination can override its inbound notes.
3. Enter `stops` in travel order. Use `id` for the catalogue attraction and `th` and `en` for the boarding or arrival point. For buses and vans each stop after the first needs a positive `minutesFromPrevious` for the road limit. Omit a route if that estimate is unsupported. Add unambiguous aliases to `api/public-stop-names.json` when needed.
4. Choose `day` as `same`, `next` or `flex`. This controls visit placement, not a departure schedule. To allow an interchange at a shared stop, list the incoming direction ID in the outgoing line's `acceptsTransfersFrom`. Only do so when transfers are supported at all shared stops. Otherwise split the line.
5. Add a test in `api/basic-trip-road.node-test.cjs` for the new direction and a missing stop. Review the expected migration counts when expanding coverage. Run the trip API tests with Node 22.13+ and run the PublicTripDays tests in both languages. Rebuild both the API and frontend when changing line data.

## Search limits

Search is within one province. It keeps requested stops in order, avoids repeats and allows up to three visits per day across one to five days. Among explored complete paths it prefers fewer changes, then fewer legs. It examines at most 4,096 states per request. When no full path fits, the fallback can preserve requested places on separate days with an unknown connection. Missing links never imply a through service.

Public plans stay partial. A line match does not confirm a ticket, a same-vehicle ride, a fare, an accessible transfer, or a timed connection. Recheck the operator before travel.
