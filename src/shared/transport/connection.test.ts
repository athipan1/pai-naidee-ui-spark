import { describe, it, expect } from "vitest";
import { connectTrip, connectionKind, checkedTotal } from "./connection";
import { planJourneys } from "./hubGraph";
import { transportGraph } from "./hubSeed";
import { tripExpenseLedger } from "./tripExpenses";

describe("interprovince arrival", () => {
  const journey = planJourneys(transportGraph, "rayong", "khao-sok").find(
    (x) => x.kind === "coach-ticket"
  )!;
  const choice = {
    id: "t",
    destinationId: "khao-sok",
    title: "Test",
    estimatePerPerson: null,
    journey,
  };
  const days = [
    {
      day: 1,
      stops: [{ id: "curated-khao-sok-national-park", name: "Khao Sok" }],
    },
  ];
  it("keeps the feeder separate and the through ticket together", () => {
    const c = connectTrip(choice, days, "en")!;
    expect(c.outbound).toHaveLength(2);
    expect(c.outbound[1].path).toContain("Surat Thani Bus Terminal");
    expect(c.kind).toBe("park");
    expect(c.local).toHaveLength(1);
    expect(new URL(c.map).searchParams.get("destination")).toContain(
      "Khao Sok"
    );
  });
  it("does not connect a different arrival or empty itinerary", () => {
    expect(
      connectTrip({ ...choice, destinationId: "hat-yai" }, days, "th")
    ).toBeNull();
    expect(connectTrip(choice, [], "en")).toBeNull();
  });
  it("distinguishes airport from a terminal requiring confirmation", () => {
    const id = "cms:b2438f57-cece-4be7-ae09-cd2e0036153b";
    expect(connectionKind("hkt", id)).toBe("airportBus");
    expect(connectionKind("phuketBus", id)).toBe("checkTerminal");
    expect(connectionKind("cnx", id)).toBe("unknown");
    expect(
      connectionKind(
        "rail:pak-chong",
        "cms:aef16050-bc28-4c18-a4a9-f9113763a30c"
      )
    ).toBe("station");
  });
  it("requires every fare and keeps satang and explicit zero", () => {
    for (const v of [[], ["", "50"], ["-1"], ["500000", "0.01"], ["abc"]])
      expect(checkedTotal(v)).toBeNull();
    const local = checkedTotal(["๐", "100.11", "200.22"]);
    expect(local).toBe(300.33);
    expect(
      tripExpenseLedger(
        5000,
        1250,
        { localTransport: String(local), outbound: "1250" },
        [],
        true
      ).balance
    ).toBe(3449.67);
  });
});
