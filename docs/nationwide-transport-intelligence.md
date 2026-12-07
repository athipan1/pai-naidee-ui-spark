# Phase 3: nationwide transport intelligence

The selector recognizes all **77 provinces**, including those without verified transport links. A province is not an invented terminal. When no complete chain of documented or explicitly user-arranged legs is available, show operator links without claiming the route runs, publishing prices, or enabling route selection. Compare options by fewer connections, not presumed speed or price.

## Sources and provenance

- **State Railway of Thailand:** [Northern](https://ttsview.railway.co.th/SRT_Schedule2022.php?line=1&ln=th&trip=1), [Northeastern](https://ttsview.railway.co.th/SRT_Schedule2022.php?line=2&ln=th&trip=1), [Eastern](https://ttsview.railway.co.th/SRT_Schedule2022.php?line=3&ln=th&trip=1), [Southern / western branches](https://ttsview.railway.co.th/SRT_Schedule2022.php?line=4&ln=th&trip=1), [Maha Chai line](https://ttsview.railway.co.th/SRT_Schedule2022.php?line=5&ln=th&trip=1). Checked 2026-12-07 in both directions. `railNetworks.json` keeps only selected station names, directional co-stops and example train numbers, not copied schedules or fares. A rail leg requires the same train to stop at both endpoints in that direction. Starting with 50 stations across 41 provinces; this is not the full railway network. Check live schedules and fares on [D-Ticket](https://dticket.railway.co.th/).
- **Bus:** [BKS 999](https://tstweb.transport.co.th/Home), with dated operator announcements for Bangkok–Khao Kho and the southbound Phuket and Hat Yai routes. Preserve the Rayong–Khao Sok through-ticket option separately. A bus listing does not verify availability on the intended date.
- **Air and ferry:** [Thai Airways](https://www.thaiairways.com/flights/en-th/) for Bangkok Suvarnabhumi–Chiang Mai and Bangkok Suvarnabhumi–Phuket, [Seatran Ferry](https://www.seatranferry.com/info/seatran_ferry) for Donsak–Nathon. Existing Surat Thani flight and local connectors remain. Never imply that an airport, train station or bus terminal is interchangeable with another in the same province.

## Rules

- Walk up to six connected graph legs with at most two trunk services. No implicit terminal changes, no arbitrary reversal, no cycles. Surface self-arranged transfers explicitly: they are not confirmed or priced. A through-ticket is still one service with an internal interchange and is not a transfer hub.
- First and last road links are not presumed unless modeled. Trip options stop at the named transport hub, not at the traveler’s hotel. No live ticket inventory, automatic bookings, paid API calls, scraping at runtime or GPS collection. Fuel estimates retain the existing manual-distance flow; no invented road distance.
- Dated seed is reviewed separately from real-time schedules, with example train numbers only. When refreshing, ensure both direction tables show the same numbered train at both endpoints before retaining a leg; check special/out-of-service services, geographical identity and turning points.
- The deployed Phase 2 may precede the Phase 1 conversation branch; Phase 3 preview is built on the combined code and is not independently approved for merge.
