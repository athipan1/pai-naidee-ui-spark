# Public transport routing

A curated, directed network replaces the Rayong-to-Khao-Sok public transport
list. It is not a nationwide catalogue or a booking integration. It does not
request geolocation or call third-party fare/search APIs.

- `src/shared/transport/hubSeed.ts`: physical nodes, province departure choices,
  attraction arrival stops, and directed legs. A new destination can share any
  existing long-distance leg; add its stop/alias and checked last-mile links.
  Keep a terminal and an operator's downtown office as separate nodes even
  within the same province. Do not infer a return service from an outbound leg.
- `hubGraph.ts`: builds a continuous outbound journey for each available mode,
  across access rides, one long-distance leg, then the last mile. It can skip
  access where a trip starts at a hub, or use a local last-mile service alone.
  A separately arranged terminal transfer is an explicit graph edge and shown
  to the traveler; fewer rides and transfers rank ahead of more complex routes.
  A flight is offered only if there is a connected path to and from checked
  airports, not guessed based on distance alone. The first seeded air corridor
  serves the long Rayong/Bangkok-to-Surat Thani trip.
- Seed coverage: origins Rayong, Bangkok, Surat Thani town; arrival stops Khao
  Sok (Phanom minivan office or entrance pavilion, not a hotel pickup or dam pier) and Seatran Donsak.
  Bangkok users start at the terminal or airport named on each card.
- Do not add a fare unless a seller verifies the same direction, boarding
  point, and arrival point. A dated estimate is one-way per person and expires
  at `reviewAt` without removing its source. Unknown fares and taxi/transfer
  costs prevent a total from being shown. Use the seller's site for price,
  dates, exact stops, and separate bookings. This does not validate feasible
  same-day connections or automatically price flights. Fuel stays separate.

## Sources checked 2026-12-07

- [ThaiRoute / Rayong Tour](https://thairoute.com/en-us/timetable/rayongtour/Rayong-Tour)
  for outbound Rayong to Sai Tai Mai / Ekkamai boarding points and
  [BH Rayong](https://booking.bh-rayong.com/bus/rayong-bus-terminal-2/suvarnabhumi-airport-bus-stop-bh-rayong-gate-5/35953)
  for Rayong to Suvarnabhumi.
- [ThaiRoute](https://booking.thairoute.com/bus/bangkok/surat-thani/6119)
  for the Southern Bus Terminal to Surat Thani Bus Terminal leg.
- [Vietjet](https://www.vietjetair.com/th/flight-tickets/flights-from-bangkok-to-surat-thani)
  and [AirAsia MOVE](https://www.airasia.com/flights/th/th/from-bangkok-don-mueang-dmk-to-surat-thani-urt/)
  for flights from the respective Bangkok airports to URT.
- [Phantip Travel](https://www.phantiptravel.com/how-to-get-to-khao-sok-national-park)
  and its [airport listing](https://12go.asia/en/travel/surat-thani-airport/khao-sok-national-park)
  for Khao Sok access; [12Go's downtown departure](https://12go.asia/en/bus/phantip-travel-surat-thani/seatran-donsak-pier)
  and [airport van listings](https://12go.asia/en/van/surat-thani-airport/donsak) for Seatran Donsak.

### Optional through-coach ticket
[BusX / Krung Siam Tour](https://booking.busx.com/bus/bangkok-bus-terminal-southern-sai-tai-mai/khao-sok-national-park-bus-stop-pavilion-at-the-entrance/718429)
lists one ticket from Sai Tai Mai via Surat Thani Bus Terminal to the entrance
pavilion. The graph keeps the pavilion distinct from the Phanom minivan office.
The intermediate terminal is displayed but is not a bookable edge or join point
for this ticket. The operator's connection protection is subject to the seller's
terms and does not apply to the independently booked Rayong feeder. The preview
does not hardcode a fare for this ticket; its link is for checking the selected
date. No affiliate enrollment or tracked link.

### Using a route in the planner
The primary action selects a route in this chat; it does not reserve tickets.
Seller links stay inside the expanded details. If all fares are available the
planner can deduct a one-way per-person estimate multiplied by the party size;
otherwise it asks for the checked outbound total for the whole party and every
leg. The remainder (not the original budget) is passed to the itinerary API.
No allowance for the return leg is deducted. The selection is cleared if the
user changes to a different trip or starts a new chat.
