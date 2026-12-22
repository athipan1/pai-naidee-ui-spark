import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  useAllAttractions,
  useAttractionDetail,
} from "@/shared/hooks/useAttractionQueries";
import { localizedProvince } from "@/shared/i18n/placeLocalization";
import { HttpStatusError } from "@/shared/utils/queryPolicy";
import ResultsMap, {
  hasValidCoordinates,
  type ResultsMapPlace,
} from "./ResultsMap";

type Props = {
  id: string;
  language: "th" | "en";
  filters?: { search?: string; category?: string; province?: string };
};

// A deep link should cost one detail request, not a poll of every catalogue page.
export default function LinkedPlaceMap({ id, language, filters }: Props) {
  const th = language === "th";
  const [all, setAll] = useState(false);
  const detail = useAttractionDetail(id, {
    enabled: !all,
    refetchInterval: false,
  });
  const catalogue = useAllAttractions(filters, {
    enabled: all,
    refetchInterval: false,
  });
  const query = all ? catalogue : detail;
  const single = detail.data;
  const raw: ResultsMapPlace[] = all
    ? (catalogue.data?.attractions ?? [])
    : single?.id === id
      ? [{ ...single, image: single.image || single.images?.[0] || "" }]
      : [];
  const places = raw.filter(hasValidCoordinates);
  const selected = places.find((p) => p.id === id);
  const coords = selected?.coordinates ?? selected?.location;
  const missing =
    query.error instanceof HttpStatusError && query.error.status === 404;
  return (
    <div className="space-y-3">
      <div className="near-actions">
        <Button variant="outline" onClick={() => setAll(!all)}>
          {all
            ? th
              ? "กลับไปยังสถานที่ที่เลือก"
              : "Show selected place"
            : th
              ? "ดูสถานที่ทั้งหมดตามตัวกรอง"
              : "Show all matching places"}
        </Button>
      </div>
      {query.isLoading ? (
        <p role="status">{th ? "กำลังโหลดสถานที่…" : "Loading places…"}</p>
      ) : query.error ? (
        <div className="near-message" role="alert">
          {missing
            ? th
              ? "ไม่พบสถานที่นี้"
              : "Place not found"
            : th
              ? "โหลดข้อมูลสถานที่ไม่สำเร็จ"
              : "Could not load places from the server."}
          <Button variant="outline" onClick={() => void query.refetch()}>
            {th ? "ลองอีกครั้ง" : "Retry"}
          </Button>
        </div>
      ) : (
        <>
          {places.length > 0 ? (
            <ResultsMap
              places={places}
              currentLanguage={language}
              target={coords ? [coords.lat, coords.lng] : undefined}
              zoom={coords ? 13 : undefined}
            />
          ) : (
            <p role="status">
              {th
                ? "ไม่พบสถานที่ที่มีพิกัดในชุดนี้"
                : "No places with map coordinates."}
            </p>
          )}
          {all && (
            <p className="text-sm text-muted-foreground">
              {th
                ? "แสดง " + places.length + " สถานที่จากฐานข้อมูล"
                : "Showing " + places.length + " database locations"}
            </p>
          )}
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(all ? places : raw).map((p) => (
              <li className="rounded-xl border bg-card px-4 py-2" key={p.id}>
                <Link
                  className="flex min-h-11 items-center font-semibold text-primary hover:underline"
                  to={"/attraction/" + encodeURIComponent(p.id)}
                >
                  {th ? p.nameLocal || p.name : p.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {localizedProvince(p, language)}
                  {p.distanceKm != null &&
                    " · " + p.distanceKm.toFixed(1) + " km"}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
