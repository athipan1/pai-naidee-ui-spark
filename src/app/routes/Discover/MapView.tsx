import { lazy, Suspense, useState } from "react";
import { LocateFixed, MapPin, RefreshCw, Search } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useNearbyAttractions } from "@/shared/hooks/useAttractionQueries";
import { nearbyMapPlaces } from "@/shared/utils/nearbyPlaces";
import { NearbyResults, type NearbyVisit } from "./NearbyResults";
import "../../styles/nearby.css";

const LinkedPlaceMap = lazy(() => import("./LinkedPlaceMap"));
const RADII_KM = [5, 10, 25, 50, 100] as const;

interface MapViewProps {
  currentLanguage: "th" | "en";
  selectedAttractionId?: string;
  filters?: { search?: string; category?: string; province?: string };
  onSearch: () => void;
}

export default function MapView({
  currentLanguage,
  selectedAttractionId,
  filters,
  onSearch,
}: MapViewProps) {
  const th = currentLanguage === "th";
  const client = useQueryClient();
  const route = useLocation();
  // Never serialize the location to the route or persistent browser storage.
  const visitKey = ["nearby-return", route.key] as const;
  const [visit] = useState(() => client.getQueryData<NearbyVisit>(visitKey));
  const [point, setPoint] = useState(visit?.point);
  const [radius, setRadius] = useState(visit?.radius ?? 25);
  const [locating, setLocating] = useState(false);
  const [failure, setFailure] = useState<"unavailable" | "denied" | "failed">();
  const [mapped, setMapped] = useState(visit?.mapped ?? false);
  const [restore, setRestore] = useState(visit);
  const nearby = useNearbyAttractions(point ?? null, radius);
  const places = nearbyMapPlaces(nearby.data?.attractions ?? [], "", radius);
  const next = RADII_KM.find((r) => r > radius);
  const showLink = selectedAttractionId && !point && !locating;
  const searchButton = (
    <Button variant="outline" onClick={onSearch}>
      <Search aria-hidden />
      {th ? "ค้นหาแบบไม่ใช้ตำแหน่ง" : "Search without location"}
    </Button>
  );

  function locate() {
    if (locating) return;
    client.removeQueries({ queryKey: visitKey, exact: true });
    setRestore(undefined);
    setPoint(undefined);
    setMapped(false);
    if (!navigator.geolocation) {
      setFailure("unavailable");
      return;
    }
    setLocating(true);
    setFailure(undefined);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPoint({
          lat: Math.round(coords.latitude * 1000) / 1000,
          lng: Math.round(coords.longitude * 1000) / 1000,
        });
        setLocating(false);
      },
      (e) => {
        setLocating(false);
        setFailure(e.code === 1 ? "denied" : "failed");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  function changeRadius(value: number) {
    setRadius(value);
    setRestore(undefined);
    if (!point && !locating) locate();
  }

  const waiting = (
    <div role="status" className="near-loading">
      {locating
        ? th
          ? "กำลังขอตำแหน่งจากเบราว์เซอร์…"
          : "Waiting for your browser location…"
        : th
          ? "กำลังโหลดสถานที่…"
          : "Loading places…"}
      <div
        className="h-36 rounded-2xl bg-muted motion-safe:animate-pulse"
        aria-hidden
      />
    </div>
  );
  return (
    <section
      className="near-shell travel-wrap"
      data-testid="real-attractions-map"
    >
      <div className="near-top">
        <h2>{th ? "ค้นหาสถานที่ใกล้คุณ" : "Explore nearby places"}</h2>
        <div className="near-actions">
          <label htmlFor="nearby-radius" className="text-sm">
            {th ? "รัศมี" : "Radius"}
          </label>
          <select
            id="nearby-radius"
            aria-describedby="nearby-privacy"
            value={radius}
            onChange={(e) => changeRadius(Number(e.target.value))}
          >
            {RADII_KM.map((r) => (
              <option key={r} value={r}>
                {r} {th ? "กม." : "km"}
              </option>
            ))}
          </select>
          <Button
            onClick={locate}
            aria-describedby="nearby-privacy"
            disabled={locating}
          >
            <LocateFixed aria-hidden />
            {th ? "ค้นหาใกล้ฉัน" : "Find near me"}
          </Button>
        </div>
      </div>
      <p id="nearby-privacy" className="near-privacy">
        {point
          ? th
            ? "ใช้พิกัดโดยประมาณ · เปลี่ยนรัศมีได้โดยไม่ต้องขอตำแหน่งซ้ำ"
            : "Approximate location · Change radius without requesting location again"
          : th
            ? "กดค้นหาใกล้ฉันหรือเปลี่ยนรัศมีเพื่อขอใช้ตำแหน่งโดยประมาณ"
            : "Find near me or change the radius to request approximate location."}
      </p>
      {failure && (
        <div className="near-message">
          <p role="alert">
            {failure === "denied"
              ? th
                ? "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง กรุณาเปิดสิทธิ์ในเบราว์เซอร์"
                : "Location permission was denied."
              : failure === "unavailable"
                ? th
                  ? "อุปกรณ์นี้ไม่รองรับการระบุตำแหน่ง"
                  : "Geolocation is unavailable."
                : th
                  ? "ไม่สามารถรับตำแหน่งได้ กรุณาลองอีกครั้ง"
                  : "Unable to determine your location."}
          </p>
          {searchButton}
        </div>
      )}
      {!failure && !point && !locating && !showLink && (
        <div className="near-message">
          <div className="near-rings" aria-hidden>
            <MapPin />
          </div>
          <h3>{th ? "ออกไปเที่ยวรอบตัวคุณ" : "Explore your surroundings"}</h3>
          <p>
            {th
              ? "เลือกรัศมีเพื่อดูรูปและระยะทาง แล้วเปิดแผนที่เมื่อต้องการ"
              : "Choose a radius to see photos and distances. Open the map when you need it."}
          </p>
          {searchButton}
        </div>
      )}
      {showLink && (
        <Suspense fallback={waiting}>
          <LinkedPlaceMap
            id={selectedAttractionId}
            filters={filters}
            language={currentLanguage}
          />
        </Suspense>
      )}
      {(locating || (point && nearby.isLoading)) && waiting}
      {point && nearby.error && (
        <div className="near-message" role="alert">
          {th
            ? "โหลดข้อมูลสถานที่จากเซิร์ฟเวอร์ไม่สำเร็จ"
            : "Could not load places from the server."}
          <Button
            variant="outline"
            onClick={() => void nearby.refetch()}
            disabled={nearby.isFetching}
          >
            <RefreshCw aria-hidden />
            {th ? "ลองอีกครั้ง" : "Retry"}
          </Button>
        </div>
      )}
      {point && nearby.data && places.length === 0 && !nearby.error && (
        <div className="near-message">
          <p role="status">
            {th
              ? "ยังไม่พบสถานที่ในฐานข้อมูลภายในรัศมีนี้"
              : "No catalogued places within this radius."}
          </p>
          {next && (
            <Button variant="outline" onClick={() => changeRadius(next)}>
              {th ? "ขยายรัศมีค้นหา" : "Expand search radius"} · {next}{" "}
              {th ? "กม." : "km"}
            </Button>
          )}
          {searchButton}
        </div>
      )}
      {point && places.length > 0 && (
        <NearbyResults
          key={radius}
          {...{ point, radius, mapped, places, restore }}
          language={currentLanguage}
          more={!!nearby.data?.hasMore}
          onView={setMapped}
          remember={(v) => client.setQueryData<NearbyVisit>(visitKey, v)}
        />
      )}
      <p className="near-privacy">
        {th
          ? "ใช้ตำแหน่งเพื่อค้นหาเท่านั้น ไม่บันทึกลงฐานข้อมูลผู้ใช้ (ผู้ให้บริการอาจมีบันทึกคำขอ)"
          : "Used only for nearby search, not saved to a user database (the service provider may log requests)."}
      </p>
    </section>
  );
}
