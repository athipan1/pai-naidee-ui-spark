import TripFareCheck from "./TripFareCheck";
import { useState } from "react";
import { returnTrip } from "@/shared/transport/returnTrip";
import { modeLabel } from "@/shared/transport/connection";
import { parseMoney, type RouteChoice } from "@/shared/transport/routeBudget";
import {
  moneySum,
  type tripExpenseLedger,
} from "@/shared/transport/tripExpenses";
import type { ScheduleDay } from "@/shared/utils/itinerarySchedule";

type Props = {
  choice: RouteChoice;
  days: ScheduleDay[];
  people: number;
  th: boolean;
  estimated: boolean;
  pending: boolean;
  ledger: ReturnType<typeof tripExpenseLedger>;
  apply: (value: string) => void;
};
export default function TripReturn({
  choice,
  days,
  people,
  th,
  estimated,
  pending,
  ledger,
  apply,
}: Props) {
  const lang = th ? "th" : "en";
  const trip = returnTrip(choice, days, lang);
  const [draft, setDraft] = useState("");
  if (!trip || ledger.outboundCost === null) return null;
  const l = (a: string, b: string) => (th ? a : b);
  const money = (v: number) =>
    v.toLocaleString(th ? "th-TH" : "en-US") + l(" บาท", " THB");
  const price = parseMoney(draft);
  const { returnTransport: fare, localTransport: local } = ledger.extras;
  const link = "inline-flex min-h-11 items-center underline text-primary";
  return (
    <section
      aria-label={l("แผนเดินทางขากลับ", "Return journey")}
      className="space-y-3 rounded-2xl border border-teal-600/40 bg-card p-4 text-sm"
    >
      <h3 className="text-base font-semibold">
        {l("ขากลับจาก", "Return from")} {trip.name}
      </h3>
      {trip.legs.length ? (
        <>
          {!trip.station && (
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="font-semibold">
                {l("จุดออกเดินทาง", "Get to")} {trip.departure}
              </p>
              {trip.boat && (
                <p>
                  {l(
                    "ยืนยันเรือกลับท่าเขื่อนเชี่ยวหลานกับผู้จัดทัวร์ก่อน",
                    "Confirm the boat back to Cheow Lan Pier with your tour operator first."
                  )}
                </p>
              )}
              <p>
                {trip.isLake
                  ? l(
                      "เช็กจุดรับรถตู้จากเขื่อนและเผื่อเวลาต่อรถไฟ",
                      "Check minivan pickup at the dam and allow time to board the train."
                    )
                  : trip.airport
                    ? l(
                        "เช็กป้ายรถสายขึ้นเหนือไปสนามบินและเผื่อเวลาเช็กอิน",
                        "Check the northbound airport stop and allow time for check-in."
                      )
                    : l(
                        "ยังไม่ยืนยันรถไปจุดขึ้นโดยสาร นัดรถรับหรือเช็กเส้นทางก่อนจอง",
                        "Transfer unconfirmed. Arrange pickup or check directions before booking."
                      )}
              </p>
              <div className="flex flex-wrap gap-x-4">
                {trip.source && (
                  <a
                    className={link}
                    href={trip.source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {trip.source.name}
                  </a>
                )}
                <a
                  className={link}
                  href={trip.map}
                  target="_blank"
                  rel="noreferrer"
                >
                  {trip.boat
                    ? l("ดูทางจากท่าเรือ", "Directions from pier")
                    : l("ดูทางในแผนที่", "Get directions")}
                </a>
              </div>
            </div>
          )}
          <ol className="space-y-2">
            {trip.legs.map((leg, i) => (
              <li key={i} className="border-l-2 border-teal-600 pl-3">
                <p className="font-semibold">{modeLabel[leg.mode][lang]}</p>
                <p>
                  {leg.from} → {leg.to}
                </p>
                {leg.source && (
                  <a
                    className={link}
                    href={leg.source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {l("ตรวจรอบและราคา", "Check times and fares")} ·{" "}
                    {leg.source.name}
                  </a>
                )}
              </li>
            ))}
          </ol>
          {trip.changed && (
            <p>
              {l(
                "จุดกลับถึงกรุงเทพฯ ต่างจากจุดออกเดินทาง",
                "You arrive at a different Bangkok terminal."
              )}
            </p>
          )}
          <p>
            {l(
              "ตรวจรอบต่อและที่นั่งแยกทุกช่วง วางแผนจากจุดลงสุดท้ายกลับบ้านด้วย",
              "Check each departure and seat separately. Arrange the final trip home."
            )}
          </p>
        </>
      ) : (
        <p>
          {l("ยังไม่มีข้อมูลเส้นทางกลับครบถึง", "No supported return route to")}{" "}
          {trip.home}
        </p>
      )}
      <div className="space-y-2 border-t pt-3">
        <p>
          {l(
            "รวมตั้งแต่จุดเที่ยวสุดท้ายถึงบ้าน ไม่ต้องนับส่วนที่จ่ายไปแล้วซ้ำ กรอก 0 เมื่อรวมในตั๋วแล้ว",
            "Count travel home from the final visit. Exclude costs already counted. Enter 0 if fully included."
          )}
        </p>
        {trip.legs.length > 0 && (
          <TripFareCheck
            returning
            th={th}
            people={people}
            pending={pending}
            items={[
              ...(trip.station
                ? []
                : [
                    {
                      title: trip.name + " → " + trip.departure,
                      source: trip.source ?? undefined,
                      airportBus: trip.airport,
                    },
                  ]),
              ...trip.legs.map((leg) => ({
                title: leg.from + " → " + leg.to,
                source: leg.source,
              })),
              { title: trip.home + l(" → บ้าน", " → Home") },
            ]}
            onApply={(amount) => {
              setDraft("");
              apply(String(amount));
            }}
          />
        )}
        <fieldset disabled={pending} className="space-y-2">
          <label className="block">
            {l("ขากลับทั้งกลุ่ม (บาท)", "Group return fare (THB)")}
            <input
              inputMode="decimal"
              className="mt-1 min-h-11 w-full rounded-lg border bg-background px-3 text-base"
              value={draft}
              maxLength={16}
              placeholder={
                fare === null ? l("ยังไม่ทราบ", "Unknown") : String(fare)
              }
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          {draft && price === null && (
            <p role="alert">
              {l("กรอกจำนวนเงิน 0–500,000 บาท", "Enter 0–500,000 THB.")}
            </p>
          )}
          <button
            type="button"
            className="min-h-11 rounded-lg bg-teal-700 px-3 font-medium text-white disabled:opacity-50"
            disabled={price === null || price === fare}
            onClick={() => {
              if (price !== null) {
                apply(String(price));
                setDraft("");
              }
            }}
          >
            {l("บันทึกค่าขากลับ", "Save return fare")}
          </button>
          {fare !== null && (
            <button
              type="button"
              className="min-h-11 px-3 underline"
              onClick={() => {
                apply("");
                setDraft("");
              }}
            >
              {l("ล้างค่าขากลับ", "Clear return fare")}
            </button>
          )}
        </fieldset>
        <div
          aria-live="polite"
          className="space-y-1 rounded-xl bg-muted/60 p-3 tabular-nums"
        >
          <p>
            {l("ขากลับ", "Return")} ·{" "}
            {fare === null
              ? l("ยังไม่หักจากงบ", "Not deducted yet")
              : money(fare)}
          </p>
          {estimated && (
            <p>{l("ขาไปใช้ราคาประมาณการ", "Outbound fare is estimated.")}</p>
          )}
          {fare !== null && (
            <p>
              {l(
                "ไป–กลับ ไม่รวมในพื้นที่",
                "Round trip excluding local travel"
              )}{" "}
              · {money(moneySum([ledger.outboundCost, fare]))}
            </p>
          )}
          {fare !== null && local !== null && (
            <p>
              {l("รวมเดินทางทุกช่วง", "Total transport")} ·{" "}
              {money(moneySum([ledger.outboundCost, local, fare]))}
            </p>
          )}
          <p
            className={
              ledger.overBudget
                ? "font-semibold text-destructive"
                : "font-semibold text-primary"
            }
          >
            {ledger.overBudget
              ? l("เกินงบ", "Over budget")
              : ledger.missing.length
                ? l(
                    "คงเหลือก่อนรายการที่ยังไม่ทราบ",
                    "Remaining before unknown costs"
                  )
                : l("เหลือทั้งทริป", "Trip balance")}{" "}
            · {money(Math.abs(ledger.balance))}
          </p>
        </div>
      </div>
    </section>
  );
}
