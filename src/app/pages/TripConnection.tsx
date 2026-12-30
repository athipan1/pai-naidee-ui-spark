import { useState } from "react";
import { checkedTotal, connectTrip } from "@/shared/transport/connection";
import { parseMoney } from "@/shared/transport/routeBudget";
import { moneySum } from "@/shared/transport/tripExpenses";
import type { ScheduleDay } from "@/shared/utils/itinerarySchedule";
import type { SelectedRoute } from "./tripRevision";

type Props = {
  th: boolean;
  days: ScheduleDay[];
  ride: SelectedRoute;
  balance?: number;
  local?: string;
  apply?: (value: string) => void;
  pending: boolean;
};
export default function TripConnection({
  th,
  days,
  ride,
  balance,
  local,
  apply,
  pending,
}: Props) {
  const [fares, setFares] = useState<Record<number, string>>({});
  const lang = th ? "th" : "en";
  const trip = connectTrip(ride.choice, days, lang);
  if (!trip || !ride.ledger) return null;
  const l = (a: string, b: string) => (th ? a : b);
  const money = (n: number) =>
    n.toLocaleString(th ? "th-TH" : "en-US") + l(" บาท", " THB");
  const { kind, arrival, first, hub } = trip;
  const advice = {
    station: l(
      "ถึงสถานีเดียวกับจุดแรกแล้ว เช็กรอบต่อไปก่อนออกจากสถานี",
      "Your first stop is the arrival station. Check onward departures."
    ),
    airportBus: l(
      "ขึ้น Phuket Smart Bus สายสนามบิน–ราไวย์ หน้าอาคารผู้โดยสารในประเทศ ประตู 3 ตรวจป้ายลงและทางเดินไปหาด",
      "Look for the Phuket Smart Bus to Rawai outside Domestic Exit 3. Check the beach stop and walking distance."
    ),
    checkTerminal: l(
      "เช็กว่าลง บขส. 2 หรือไม่ หากใช่ ให้ดู Phuket Smart Bus ไปป่าตอง",
      "Confirm arrival at Terminal 2 before using the Phuket Smart Bus to Patong."
    ),
    park: l(
      "จุดลงรถกับทางเข้าอุทยานอาจอยู่คนละจุด ยืนยันจุดรับกับที่พักและเผื่อเวลาเดินทางต่อ",
      "Confirm pickup with your accommodation. Allow time between the drop-off and park entrance."
    ),
    van:
      (hub === "suratTerminal"
        ? l(
            "จัดรถไปสำนักงานพันทิพย์ในเมืองก่อน ",
            "Arrange a transfer to Phantip’s town office first. "
          )
        : "") +
      l(
        "เช็กรถตู้พันทิพย์ไปจุดจอดเขาสก แล้วนัดรถต่อเข้าอุทยาน",
        "Check Phantip vans to Khao Sok, then arrange onward pickup to the park."
      ),
    unknown: l(
      "ยังยืนยันรถต่อไม่ได้ ตรวจจุดขึ้นรถและเวลารับกับที่พักก่อนจอง",
      "No confirmed connection. Check pickup location and time with your accommodation before booking."
    ),
  }[kind];
  const total = checkedTotal(trip.local.map((_, i) => fares[i] ?? ""));
  const saved = parseMoney(local ?? "");
  return (
    <section
      aria-label={l(
        "เส้นทางจากต้นทางถึงจุดเที่ยว",
        "Journey to your first stop"
      )}
      className="space-y-3 rounded-2xl border border-teal-600/40 bg-card p-4 text-sm"
    >
      <h3 className="text-base font-semibold">
        {l("จากต้นทางถึงจุดเที่ยวแรก", "From departure to your first stop")}
      </h3>
      <ol className="space-y-3">
        {trip.outbound.map((leg, i) => (
          <li key={i} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-teal-700 text-xs text-white">
              {i + 1}
            </span>
            <div>
              <p className="font-medium">{leg.path}</p>
              <p className="text-muted-foreground">
                {leg.mode}
                {leg.through && l(" · ตั๋วเดียว ", " · One ticket ")}
                {leg.through}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div className="rounded-xl bg-muted/60 p-3">
        <p className="font-semibold">
          {kind === "station" ? first : arrival + " → " + first}
        </p>
        <p className="mt-1">{advice}</p>
        {kind !== "station" && (
          <div className="flex flex-wrap gap-x-4">
            {(kind === "airportBus" ||
              kind === "checkTerminal" ||
              kind === "van") && (
              <a
                className="py-3 underline"
                target="_blank"
                rel="noreferrer"
                href={
                  kind === "van"
                    ? "https://www.phantiptravel.com/how-to-get-to-khao-sok-national-park"
                    : "https://phuketsmartbus.com/timetable"
                }
              >
                {l("เช็กรอบกับผู้ให้บริการ", "Check operator")}
              </a>
            )}
            <a
              className="py-3 underline"
              target="_blank"
              rel="noreferrer"
              href={trip.map}
            >
              {l("ดูทางต่อใน Google Maps", "Check Google Maps")}
            </a>
          </div>
        )}
      </div>
      <p>
        {l("ขาไปรวมทุกคน", "Group outbound")} · {money(ride.ledger.outbound)}
        {ride.ledger.estimated && l(" (ประมาณ)", " (estimate)")}
      </p>
      {apply && trip.local.length > 0 && (
        <>
          <p aria-live="polite" className="font-semibold">
            {saved === null
              ? l("ยังไม่รวมค่าเดินทางในพื้นที่", "Local fares still unknown")
              : l("รวมขาไปและในพื้นที่", "Outbound + local") +
                " · " +
                money(moneySum([saved, ride.ledger.outbound]))}
          </p>
          {saved !== null && balance !== undefined && (
            <p
              className={
                balance < 0
                  ? "font-medium text-destructive"
                  : "font-medium text-primary"
              }
            >
              {balance < 0
                ? l("เกินงบ", "Over budget")
                : l(
                    "เหลือหลังหักยอดที่ทราบ",
                    "Remaining after known expenses"
                  )}{" "}
              · {money(Math.abs(balance))}
            </p>
          )}
          <details className="rounded-xl border px-3">
            <summary className="cursor-pointer py-3 font-medium">
              {l("คำนวณค่าต่อรถทีละช่วง", "Calculate local fares by leg")}
            </summary>
            <p>
              {l(
                "กรอกยอดทั้งกลุ่มทุกช่วง รวมค่ารถรับส่ง ใส่ 0 เมื่อฟรีหรือรวมในตั๋วแล้ว ยอดนี้จะแทนค่าเดินทางในพื้นที่เดิม ไม่รวมขากลับ",
                "Enter group totals including pickups. Use 0 for free or included legs. This replaces the local total and excludes the return."
              )}
            </p>
            <fieldset disabled={pending}>
              {trip.local.map((path, i) => (
                <label key={i} className="my-3 block">
                  {path}
                  <input
                    inputMode="decimal"
                    className="mt-1 min-h-11 w-full rounded-lg border bg-background px-3 text-base"
                    placeholder={l("บาท", "THB")}
                    maxLength={16}
                    value={fares[i] ?? ""}
                    onChange={(e) =>
                      setFares({ ...fares, [i]: e.target.value })
                    }
                  />
                </label>
              ))}
              <p role="status">
                {total === null
                  ? l(
                      "กรอกให้ครบทุกช่วง รวมไม่เกิน 500,000 บาท",
                      "Complete all legs up to 500,000 THB"
                    )
                  : l("รวมในพื้นที่ ", "Local total ") + money(total)}
              </p>
              <button
                type="button"
                className="my-3 min-h-11 rounded-lg bg-teal-700 px-3 text-white disabled:opacity-50"
                disabled={total === null || saved === total}
                onClick={() => {
                  if (total !== null) apply(String(total));
                }}
              >
                {l("ใช้ยอดนี้ในงบทริป", "Apply to trip budget")}
              </button>
            </fieldset>
          </details>
        </>
      )}
    </section>
  );
}
