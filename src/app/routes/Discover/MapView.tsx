import { useMemo, useState } from "react";
import { Loader2, LocateFixed, MapPin, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import OptimizedImage from "@/components/common/OptimizedImage";
import {
  useAllAttractions,
  useNearbyAttractions,
} from "@/shared/hooks/useAttractionQueries";
import { localizedProvince } from "@/shared/i18n/placeLocalization";

import ResultsMap, { hasValidCoordinates, THAILAND_CENTER } from "./ResultsMap";

const RADII_KM = [5, 10, 25, 50, 100] as const;

type NearbyVisit = {
  location: { lat: number; lng: number };
  radiusKm: number;
};

interface MapViewProps {
  currentLanguage: "th" | "en";
  selectedAttractionId?: string;
  filters?: { search?: string; category?: string; province?: string };
}

const MapView = ({
  currentLanguage,
  selectedAttractionId,
  filters,
}: MapViewProps) => {
  const queryClient = useQueryClient();
  const route = useLocation();
  // Only restore this history entry; the cache is in memory in this tab.
  const visitKey = ["nearby-return", route.key] as const;
  const [previousVisit] = useState(() =>
    queryClient.getQueryData<NearbyVisit>(visitKey)
  );
  const [location, setLocation] = useState<NearbyVisit["location"] | null>(
    previousVisit?.location ?? null
  );
  const [radiusKm, setRadiusKm] = useState(previousVisit?.radiusKm ?? 25);
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);
  const [showNearby, setShowNearby] = useState(Boolean(previousVisit));
  // A requested place deep link must stay usable without location permission.
  const showCatalogue = !showNearby && Boolean(selectedAttractionId);
  const hasMapResults = showNearby || showCatalogue;
  const catalogue = useAllAttractions(filters, { enabled: showCatalogue });
  const nearby = useNearbyAttractions(showNearby ? location : null, radiusKm);
  const rawPlaces = showNearby
    ? nearby.data?.attractions
    : showCatalogue
      ? catalogue.data?.attractions
      : undefined;
  const places = useMemo(
    () => (rawPlaces ?? []).filter(hasValidCoordinates),
    [rawPlaces]
  );
  const selectedPlace = places.find(
    (place) => place.id === selectedAttractionId
  );
  const selectedCoordinates =
    selectedPlace?.coordinates ?? selectedPlace?.location;
  const target: [number, number] =
    showNearby && location
      ? [location.lat, location.lng]
      : selectedCoordinates
        ? [selectedCoordinates.lat, selectedCoordinates.lng]
        : THAILAND_CENTER;
  const zoom =
    showNearby && location
      ? radiusKm <= 10
        ? 12
        : radiusKm <= 25
          ? 10
          : 9
      : selectedCoordinates
        ? 13
        : 6;
  const loading = showNearby
    ? nearby.isLoading
    : showCatalogue && catalogue.isLoading;
  const requestError = showNearby
    ? nearby.error
    : showCatalogue
      ? catalogue.error
      : null;
  const th = currentLanguage === "th";

  const findNearMe = () => {
    if (!navigator.geolocation) {
      setLocationError(
        th ? "อุปกรณ์นี้ไม่รองรับการระบุตำแหน่ง" : "Geolocation is unavailable."
      );
      return;
    }
    setLocationError("");
    setShowNearby(false);
    setLocation(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // Approximate to ~100 m before sending a URL query, limiting location precision.
        setLocation({
          lat: Math.round(coords.latitude * 1000) / 1000,
          lng: Math.round(coords.longitude * 1000) / 1000,
        });
        setShowNearby(true);
        setLocating(false);
      },
      (error) => {
        setLocationError(
          error.code === 1
            ? th
              ? "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง กรุณาเปิดสิทธิ์ในเบราว์เซอร์"
              : "Location permission was denied."
            : th
              ? "ไม่สามารถรับตำแหน่งได้ กรุณาลองอีกครั้ง"
              : "Unable to determine your location."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 }
    );
  };

  return (
    <section
      className="container mx-auto space-y-4 px-4 py-5"
      data-testid="real-attractions-map"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          {th ? "ค้นหาสถานที่ใกล้คุณ" : "Explore nearby places"}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="nearby-radius" className="text-sm">
            {th ? "รัศมี" : "Radius"}
          </label>
          <select
            id="nearby-radius"
            className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={radiusKm}
            onChange={(event) => {
              setRadiusKm(Number(event.target.value));
              // Selecting a radius is an explicit search action. Reuse the
              // current position if available, or request access only once.
              if (!location && !locating) findNearMe();
            }}
          >
            {RADII_KM.map((radius) => (
              <option key={radius} value={radius}>
                {radius} km
              </option>
            ))}
          </select>
          <Button onClick={findNearMe} disabled={locating}>
            {locating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LocateFixed className="mr-2 h-4 w-4" />
            )}
            {th ? "ค้นหาใกล้ฉัน" : "Find near me"}
          </Button>
        </div>
      </div>

      {locationError && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
        >
          {locationError}
        </p>
      )}
      {requestError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm"
        >
          {th
            ? "โหลดข้อมูลสถานที่จากเซิร์ฟเวอร์ไม่สำเร็จ"
            : "Could not load places from the server."}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void (showNearby ? nearby.refetch() : catalogue.refetch());
            }}
          >
            <RefreshCw className="mr-1 h-4 w-4" />{" "}
            {th ? "ลองอีกครั้ง" : "Retry"}
          </Button>
        </div>
      )}

      {locating && (
        <p role="status" className="text-sm text-muted-foreground">
          {th
            ? "กำลังขอตำแหน่งจากเบราว์เซอร์..."
            : "Waiting for your browser location..."}
        </p>
      )}
      {showCatalogue && (
        <ResultsMap
          places={places}
          currentLanguage={currentLanguage}
          target={target}
          zoom={zoom}
        />
      )}

      {hasMapResults &&
        (loading ? (
          <p role="status">
            {th ? "กำลังโหลดสถานที่จริง..." : "Loading places..."}
          </p>
        ) : (
          !requestError && (
            <div className="space-y-2">
              <p className={showNearby ? "sr-only" : "text-sm text-muted-foreground"}>
                {showNearby
                  ? th
                    ? `พบ ${places.length} สถานที่ในฐานข้อมูลภายใน ${radiusKm} กม. (ไม่ใช่สถานที่ทั้งหมดในพื้นที่)`
                    : `${places.length} catalogued places within ${radiusKm} km (not all places in the area).`
                  : th
                    ? `แสดง ${places.length} สถานที่จากฐานข้อมูล`
                    : `Showing ${places.length} database locations`}
              </p>
              {showNearby && places.length > 0 && (
                <p className="sr-only">
                  {th
                    ? "เรียงจากใกล้ที่สุด • ระยะทางเส้นตรงโดยประมาณ"
                    : "Nearest first • Approximate straight-line distance"}
                </p>
              )}
              {places.length === 0 && showNearby && (
                <div className="space-y-2">
                  <p>
                    {th
                      ? "ยังไม่พบสถานที่ในฐานข้อมูลภายในรัศมีนี้"
                      : "No catalogued places within this radius."}
                  </p>
                  {radiusKm < 100 && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        setRadiusKm(
                          RADII_KM.find((value) => value > radiusKm) ?? 100
                        )
                      }
                    >
                      {th ? "ขยายรัศมีค้นหา" : "Expand search radius"}
                    </Button>
                  )}
                </div>
              )}
              {showNearby ? (
                <ul
                  data-testid="nearby-photo-cards"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {places.map((place) => {
                    const name = th
                      ? place.nameLocal || place.name
                      : place.name;
                    const photo = place.image?.trim() ?? "";
                    const credit = place.mediaCredits?.find(
                      (item) => item.url === photo
                    );
                    const distance = place.distanceKm;
                    return (
                      <li
                        key={place.id}
                        className="overflow-hidden rounded-xl border bg-card text-card-foreground"
                      >
                        <Link
                          to={`/attraction/${encodeURIComponent(place.id)}`}
                          aria-label={name}
                          onClick={(event) => {
                            if (location && !event.defaultPrevented &&
                                event.button === 0 && !event.metaKey && !event.ctrlKey &&
                                !event.shiftKey && !event.altKey) {
                              queryClient.setQueryData<NearbyVisit>(visitKey, { location, radiusKm });
                            }
                          }}
                          className="group block focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                        >
                          <OptimizedImage
                            src={photo}
                            alt={name}
                            width={640}
                            height={360}
                            loading="lazy"
                            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                            cmsMaxWidth={640}
                            className="aspect-video w-full overflow-hidden bg-muted [&_img]:h-full [&_img]:w-full [&_img]:object-cover"
                            unavailableLabel={
                              th ? "รูปภาพไม่พร้อมใช้งาน" : "Image unavailable"
                            }
                          />
                          <div className="flex items-start justify-between gap-3 p-3">
                            <div className="min-w-0">
                              <h3 className="flex min-h-11 items-center font-semibold group-hover:underline group-focus-visible:underline">
                                {name}
                              </h3>
                              <p className="text-sm text-muted-foreground">
                                {localizedProvince(place, currentLanguage)}
                              </p>
                            </div>
                            {typeof distance === "number" &&
                              Number.isFinite(distance) && (
                                <span className="mt-2 shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-medium">
                                  {th ? "ประมาณ " : "About "}
                                  {distance.toFixed(1)} {th ? "กม." : "km"}
                                </span>
                              )}
                          </div>
                        </Link>
                        {credit && (
                          <a
                            href={credit.sourcePage}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block border-t px-3 py-2 text-xs text-muted-foreground underline hover:text-foreground focus-visible:text-foreground [overflow-wrap:anywhere]"
                          >
                            © {credit.photographer} · {credit.licenseName}
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {places.map((place) => (
                    <li key={place.id} className="rounded-lg border p-3">
                      <Link
                        className="flex items-center gap-2 font-medium hover:underline"
                        to={`/attraction/${encodeURIComponent(place.id)}`}
                      >
                        <MapPin className="h-4 w-4 shrink-0" />{" "}
                        {th ? place.nameLocal || place.name : place.name}
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        {localizedProvince(place, currentLanguage)}
                        {typeof place.distanceKm === "number"
                          ? ` · ${place.distanceKm.toFixed(1)} km`
                          : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        ))}
      <p className="text-xs text-muted-foreground">
        {th
          ? "ใช้ตำแหน่งเพื่อค้นหาเท่านั้น ไม่บันทึกลงฐานข้อมูลผู้ใช้ (ผู้ให้บริการอาจมีบันทึกคำขอ)"
          : "Used only for nearby search, not saved to a user database (the service provider may log requests)."}
      </p>
    </section>
  );
};

export default MapView;
