# Kanchanaburi trip growth pilot

- Public landing page: `/trips/kanchanaburi-2-days`. A static page lets crawlers and social preview bots read it without running JavaScript; keep the HTML canonical and `public/sitemap.xml` in sync.
- Preview and check the mobile home → trip → destination flow and the existing Nearby permission prompt before approving a release.
- After release, inspect the landing URL in Search Console and submit `/sitemap.xml` for the verified production property. Do not interpret discoverability as indexing or ranking.
- Example for an approved video caption: `https://pai-naidee-ui-spark.vercel.app/trips/kanchanaburi-2-days?utm_source=tiktok&utm_medium=social&utm_campaign=kanchanaburi_pilot`. Share the trip URL, not the home URL. No social posts are sent by this change.
- Measurement ships disabled. Set Railway `KANCHANABURI_TRIP_METRICS=true` only after approval to collect. No new analytics vendor, Google key, billing plan or third-party tracker is needed. If the database becomes unavailable, navigation still works.
- An authenticated admin can read the rolling 30 Bangkok-calendar-day totals from Railway `GET /api/admin/trip-metrics/kanchanaburi` with the existing admin bearer session. Read separate totals for `view`, `directions`, and `place` by source (not unique visitors, bookings, or users). Unrecognized external domains become `other`; empty referrers without a recognized campaign become `direct`. Requests are limited and no identifiers, exact referral URL or coordinates are stored with the aggregate. Apply GPC and Do Not Track.
- Compare search impressions/clicks in Search Console with the trip view and outbound-action counts after 30 days. If traffic arrives without useful actions, revise itinerary and calls to action before adding paid promotion.

## Optional short-video draft (do not post until approved)

- 0–3s: “มีวันหยุดแค่ 2 วัน ขับรถเที่ยวกาญจนบุรีไปไหนดี?”
- 3–12s: “วันแรกเดินเล่นสะพานข้ามแม่น้ำแคว ต่อด้วยย่านเมืองเก่าปากแพรก”
- 12–22s: “วันที่สองแวะน้ำตกเอราวัณ ถ้ายังมีเวลาไปต่อที่เขื่อนศรีนครินทร์”
- 22–27s: “กดดูแพลนพร้อมเส้นทางในลิงก์ได้เลย”
- Use owner-approved footage and credited media only. Do not promise current opening hours or tariffs in the clip.
