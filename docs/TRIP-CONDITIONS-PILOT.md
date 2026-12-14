# Phase 8A: Check before you go

Pilot sites are Khao Sok's Khlong Sok headquarters (not the Cheow Lan pier) and
Erawan Falls. Their points are drawn from the existing catalogue. The user
explicitly chooses a day (today through six days ahead, Thailand time) and
checks weather and park status. Province-level trips offer named pilot stops,
not province-wide conditions. No plan, budget, route, or preference is changed.
There are no Google Maps calls, GPS requests, user identities, or new spend.

## Weather
[MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation)
is queried server-side for the selected park point only. The forecast is a
summary of model samples between 06:00 and 18:00, not observed weather,
full-day highs/lows, or an official warning. The separate [TMD warning page](https://www.tmd.go.th/warning-and-events/warning-storm)
is linked directly. Warnings are not parsed or inferred automatically. The
client credits MET Norway and CC BY 4.0 and identifies the data as summarized.

In a warm API process there are only two cache keys and one in-flight request
per park. Requests respect upstream Expires and If-Modified-Since, with an
additional minimum interval and error backoff. Check the impact of cold starts
and add shared server-side caching if traffic grows before extending coverage.
If the provider is unavailable or lacks data for the selected day, the app
says so rather than inventing a forecast.

## Reviewed attraction notices
A reviewer adds entries to api/trip-condition-notices.json after checking a
DNP source and creates a reviewed PR. Each record has place (khao-sok or
erawan), scope (site or area), status (open or closed), areaTh, areaEn, sourceUrl
(HTTPS dnp.go.th), publishedAt, reviewedAt (ISO timestamps), from and through
(inclusive Thai local ISO calendar dates). Do not infer an end date or add a
permanent open default. If the provider has not stated an end date, review it
as a bounded daily observation and record only the verified day. Review again
within 48 hours for the notice to remain usable. Area closures do not imply a
park closure. A later reopening displaces an older closure at the same scope.
The registry is intentionally empty until current evidence passes these gates;
old news is not seeded as live. No new database migration or CMS action.
