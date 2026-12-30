import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  checkedAt,
  compareTotals,
  isSeatran,
  readFare,
  references,
  seatranId,
  validSearch,
} from "@/shared/transport/fareComparison";
import { thaiToday } from "@/shared/transport/fareDates";
import { checkedTotal } from "@/shared/transport/connection";
import { transportGraph } from "@/shared/transport/hubSeed";
import type { Leg } from "@/shared/transport/hubGraph";

export type FareLeg = {
  title: string;
  leg?: Leg;
  airportBus?: boolean;
  source?: Leg["source"];
};
export function outboundLegs(legs: readonly Leg[], th: boolean): FareLeg[] {
  const lang = th ? "th" : "en";
  return legs.map((leg) => ({
    leg,
    source: leg.source,
    title:
      transportGraph.hubs[leg.from].name[lang] +
      " → " +
      transportGraph.hubs[leg.to].name[lang],
  }));
}
type Props = {
  th: boolean;
  people: number;
  items: FareLeg[];
  onApply: (total: number) => void;
  pending: boolean;
  returning?: boolean;
};
type Row = {
  a?: string;
  b?: string;
  per?: boolean;
  manual?: boolean;
  entered?: number;
  date?: string;
};
const field =
  "mt-1 w-full min-w-0 min-h-11 rounded-lg border bg-background px-2 text-base";
const button =
  "min-h-11 rounded-xl bg-teal-700 px-3 py-2 font-semibold text-white disabled:opacity-50";
export default function TripFareCheck(props: Props) {
  const { th, people, returning } = props;
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");
  const [attempt, setAttempt] = useState(0);
  const today = thaiToday();
  if (!props.items.length) return null;
  return (
    <details className="min-w-0 rounded-xl border px-3 text-sm">
      <summary className="cursor-pointer py-3 font-semibold">
        {returning
          ? th
            ? "เทียบราคาขากลับ"
            : "Compare return fares"
          : th
            ? "เทียบราคาขาไป"
            : "Compare outbound fares"}
      </summary>
      <p>
        {th
          ? "ตรวจวัน จุดขึ้นลง และค่าธรรมเนียมกับผู้ขายแต่ละช่วงก่อนใช้ยอด"
          : "Confirm dates, stops and fees with each seller before using a fare."}
      </p>
      <div className="my-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          {th ? "วันเดินทาง" : "Travel date"} · {people}{" "}
          {th ? "คน" : "travelers"}
          <input
            type="date"
            className={field}
            min={today}
            max={thaiToday(Date.now() + 180 * 86400000)}
            value={date}
            onChange={(e) => {
              setSearch("");
              setDate(e.target.value);
            }}
          />
        </label>
        <button
          type="button"
          className={button}
          disabled={!validSearch(date, people) || props.pending}
          onClick={() => {
            if (validSearch(date, people)) {
              setSearch(date);
              setAttempt((n) => n + 1);
            }
          }}
        >
          {th ? "ดูราคา" : "View fares"}
        </button>
      </div>
      {search && (
        <Results
          key={JSON.stringify([
            search,
            people,
            attempt,
            props.items.map((x) => x.title),
          ])}
          {...props}
          date={search}
        />
      )}
    </details>
  );
}
function Results({
  th,
  people,
  items,
  onApply,
  pending,
  date,
  returning,
}: Props & { date: string }) {
  const [rows, setRows] = useState<Record<number, Row>>({});

  const l = (a: string, b: string) => (th ? a : b);
  const money = (n: number) =>
    n.toLocaleString(th ? "th-TH" : "en-US") + l(" บาท", " THB");
  const time = (ms: number) =>
    new Intl.DateTimeFormat(th ? "th-TH" : "en-GB", {
      timeZone: "Asia/Bangkok",
      dateStyle: "short",
      timeStyle: "short",
    }).format(ms);
  const pilot = items.findIndex((x) => x.leg && isSeatran(x.leg));
  const pilotDate = rows[pilot]?.date ?? (pilot === 0 ? date : "");
  const query = useQuery({
    queryKey: ["seatran-fare", pilotDate, people],
    enabled:
      pilot >= 0 &&
      people <= 8 &&
      validSearch(pilotDate, people) &&
      pilotDate >= date,
    queryFn: async ({ signal }) => {
      const r = await fetch("/api/travel/fare-check", {
        method: "POST",
        signal,
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          routeId: seatranId,
          date: pilotDate,
          travelers: people,
        }),
      });
      return r.ok ? await r.json() : null;
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  const quote = readFare(query.data, pilotDate, people);
  const [expired, setExpired] = useState(false);
  const deadline = quote?.expires;
  useEffect(() => {
    setExpired(false);
    if (!deadline) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, deadline - Date.now())
    );
    return () => clearTimeout(timer);
  }, [deadline]);
  const useQuote =
    !!quote && !expired && !query.isFetching && !rows[pilot]?.manual;
  function update(i: number, patch: Row) {
    setRows((prev) => ({
      ...prev,
      [i]: {
        ...prev[i],
        ...patch,
        entered: "date" in patch ? undefined : Date.now(),
      },
    }));
  }
  const comparisons = items.map((_, i) =>
    compareTotals([rows[i]?.a ?? "", rows[i]?.b ?? ""], people, !!rows[i]?.per)
  );
  const dates = items.map(
    (_, i) => rows[i]?.date ?? (i === pilot && i > 0 ? "" : date)
  );
  const datesOk = dates.every(
    (v, i) => validSearch(v, people) && (!i || v >= dates[i - 1])
  );
  const total = !datesOk
    ? null
    : checkedTotal(
        items.map((_, i) =>
          String(
            i === pilot && useQuote
              ? quote.amount
              : (comparisons[i]?.group ?? "")
          )
        )
      );
  return (
    <div className="space-y-3 pb-3">
      <p className="text-muted-foreground">
        {l(
          "เปรียบเทียบยอด A และ B จากผู้ขายสำหรับเส้นทางเดียวกัน ระบบเลือกยอดต่ำกว่าในแต่ละช่วง ราคาอ้างอิงเป็นตัวอย่างต่อคน ไม่ยืนยันที่นั่งหรือราคาวันที่เลือก กรอกยอดหลังรวมค่าธรรมเนียม ใส่ 0 เฉพาะช่วงที่ฟรีหรือรวมแล้ว",
          "Compare A and B for the same leg. The lower amount is selected. Reference fares are examples, not confirmed availability or dated prices. Include fees. Enter 0 only for free or included legs."
        )}
      </p>
      {items.map(({ leg, title, source, airportBus }, i) => {
        const row = rows[i] ?? {},
          comparison = comparisons[i];
        const legDate = row.date ?? (i === pilot && i > 0 ? "" : date);
        const examples = references(
          leg,
          legDate,
          people,
          Date.now(),
          airportBus
        );

        return (
          <div key={i} className="space-y-2 rounded-xl bg-muted/60 p-3">
            <h4 className="font-semibold">
              {i + 1}. {title}
            </h4>
            {i > 0 && (
              <label className="block">
                {l("วันออกเดินทางช่วงนี้", "Leg departure date")}
                <input
                  className={field}
                  type="date"
                  min={date}
                  max={thaiToday(Date.now() + 180 * 86400000)}
                  value={legDate}
                  onChange={(e) =>
                    update(i, {
                      date: e.target.value,
                      a: "",
                      b: "",
                      manual: false,
                    })
                  }
                />
              </label>
            )}
            {source && (
              <a
                className="inline-flex min-h-11 items-center font-medium text-primary underline"
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {l("เช็กราคาที่", "Check with")} {source.name}
              </a>
            )}
            {!!examples.length && (
              <div className="space-y-1 text-sm">
                <p>
                  {l("ราคาอ้างอิง · ตรวจเมื่อ ", "Reference · Checked ")}
                  {time(Date.parse(checkedAt))} (UTC+7)
                </p>
                {examples.map((x) => (
                  <p key={x.name}>
                    {x.name} · {money(x.price)} × {people} ={" "}
                    <strong>{money(x.group)}</strong>
                  </p>
                ))}
              </div>
            )}
            {i === pilot && (
              <div role="status">
                {query.isFetching ? (
                  l("กำลังตรวจสอบ…", "Checking…")
                ) : quote && !expired ? (
                  <>
                    <p>
                      {l("12Go รวมทั้งกลุ่ม", "12Go group total")} ·{" "}
                      {money(quote.amount)} · {time(quote.checked)} (UTC+7)
                    </p>
                    <label className="flex min-h-11 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={useQuote}
                        onChange={(e) =>
                          update(i, { manual: !e.target.checked })
                        }
                      />
                      {l("ใช้ราคานี้", "Use this fare")}
                    </label>
                  </>
                ) : (
                  l(
                    "ยังไม่มีราคายืนยันจาก 12Go สำหรับวันและจำนวนคนนี้",
                    "No verified 12Go quote for this date and group."
                  )
                )}
              </div>
            )}
            {!(i === pilot && useQuote) && (
              <>
                <label className="block">
                  {l("หน่วยราคา", "Price basis")}
                  <select
                    className={field}
                    value={row.per ? "person" : "group"}
                    onChange={(e) =>
                      update(i, {
                        per: e.target.value === "person",
                        a: "",
                        b: "",
                      })
                    }
                  >
                    <option value="group">
                      {l("รวมทั้งกลุ่ม", "Group total")}
                    </option>
                    <option value="person">{l("ต่อคน", "Per person")}</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["a", "b"] as const).map((k, j) => (
                    <label key={k} className="min-w-0">
                      {j
                        ? l("ราคา B (ถ้ามี)", "B (optional)")
                        : l("ราคา A", "Fare A")}
                      <input
                        className={field}
                        inputMode="decimal"
                        maxLength={16}
                        placeholder={l("บาท", "THB")}
                        value={row[k] ?? ""}
                        onChange={(e) => update(i, { [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                {comparison && (
                  <p>
                    {l("ยอดทั้งกลุ่ม", "Group total")} ·{" "}
                    {comparison.winner ? "B" : "A"} · {money(comparison.group)}
                    {comparison.saving > 0 &&
                      l(" ประหยัด ", " Save ") + money(comparison.saving)}
                  </p>
                )}
                {!!row.entered && (
                  <p className="text-xs">
                    {l("คุณกรอกเมื่อ ", "Entered ")}
                    {time(row.entered)} (UTC+7)
                  </p>
                )}
              </>
            )}
          </div>
        );
      })}
      <p aria-live="polite" className="font-semibold">
        {!datesOk
          ? l(
              "ตรวจวันออกเดินทางทุกช่วงให้เรียงตามลำดับ",
              "Check the departure date for each leg in order."
            )
          : total === null
            ? l(
                "กรอกให้ครบทุกช่วง รวมไม่เกิน 500,000 บาท",
                "Complete every leg, up to 500,000 THB"
              )
            : l("ยอดที่เลือกทั้งกลุ่ม · ", "Selected group total · ") +
              money(total)}
      </p>
      <button
        type="button"
        className={button}
        disabled={
          pending ||
          total === null ||
          (!returning && total === 0) ||
          query.isFetching
        }
        onClick={() => {
          if (
            !dates.every((v) => validSearch(v, people)) ||
            (useQuote && !readFare(query.data, pilotDate, people))
          ) {
            setExpired(true);
            return;
          }
          if (total !== null) {
            onApply(total);
          }
        }}
      >
        {l("ใช้ยอดนี้แทนยอดเดิม", "Replace previous total")}
      </button>
    </div>
  );
}
