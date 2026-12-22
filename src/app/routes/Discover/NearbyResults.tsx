import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  List,
  Map as MapIcon,
  MapPin,
  MapPinned,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import OptimizedImage from "@/components/common/OptimizedImage";
import {
  localizedCategory,
  localizedProvince,
} from "@/shared/i18n/placeLocalization";
import type { NearbyMapPlace } from "@/shared/utils/nearbyPlaces";
import type { Map as LeafletMap } from "leaflet";

const NearbyMap = lazy(() => import("./NearbyMap"));
export type Point = { lat: number; lng: number };
export type Camera = { center: Point; zoom: number };
export type NearbyVisit = {
  point: Point;
  radius: number;
  mapped: boolean;
  id: string;
  camera?: Camera;
  listTop: number;
};
interface Props extends Pick<NearbyVisit, "point" | "radius" | "mapped"> {
  places: NearbyMapPlace[];
  language: "th" | "en";
  more: boolean;
  restore?: NearbyVisit;
  onView: (value: boolean) => void;
  remember: (value: NearbyVisit) => void;
}

export function NearbyResults({
  places,
  point,
  radius,
  mapped,
  language,
  more,
  restore,
  onView,
  remember,
}: Props) {
  const th = language === "th";
  const [chosen, choose] = useState(restore?.id);
  const index = Math.max(
    0,
    places.findIndex((p) => p.id === chosen)
  );
  const active = places[index];
  const count = places.length;
  const map = useRef<LeafletMap | null>(null);
  const camera = useRef(restore?.camera);
  const list = useRef<HTMLUListElement>(null);
  const mapButton = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number }>();
  const name = (p: NearbyMapPlace) => (th ? p.nameLocal || p.name : p.name);

  // Adjust only the nested desktop list. Page scroll belongs to usePlaceHistory.
  useEffect(() => {
    if (!mapped || !list.current) return;
    const ul = list.current;
    if (restore?.mapped && restore.id === active.id) {
      ul.scrollTop = restore.listTop;
      return;
    }
    const row = ul.children[index];
    if (!row) return;
    const box = row.getBoundingClientRect(),
      panel = ul.getBoundingClientRect();
    if (box.top < panel.top || box.bottom > panel.bottom)
      ul.scrollTop += box.top - panel.top - 4;
  }, [active.id, index, mapped, restore]);

  function save(p: NearbyMapPlace) {
    remember({
      point,
      radius,
      mapped,
      id: p.id,
      camera: camera.current,
      listTop: list.current?.scrollTop ?? 0,
    });
  }
  function showList() {
    if (!mapped) return;
    onView(false);
    requestAnimationFrame(() => {
      const row = list.current?.children[index];
      row?.querySelector("a")?.focus({ preventScroll: true });
      row
        ?.querySelector("a")
        ?.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
  }
  function openMap(p?: NearbyMapPlace) {
    if (p) {
      choose(p.id);
      const zoom = Math.max(16, map.current?.getZoom() ?? 0);
      camera.current = { center: p.coordinates, zoom };
      map.current?.setView(p.coordinates, zoom, { animate: false });
    }
    if (!mapped) {
      onView(true);
      mapButton.current?.focus({ preventScroll: true });
      mapButton.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    }
  }
  function step(delta: number) {
    openMap(places[(index + delta + count) % count]);
  }
  function card(p: NearbyMapPlace, i: number, preview = false) {
    const photo = p.image?.trim() ?? "";
    const credit = p.mediaCredits?.find((c) => c.url === photo);
    const source = credit?.sourcePage;
    const attribution = credit && (
      <>
        © {credit.photographer} · {credit.licenseName}
      </>
    );
    const dist = p.distanceKm;
    return (
      <article
        className="near-card"
        data-active={(mapped || chosen !== undefined) && active.id === p.id}
        data-mascot-avoid=""
      >
        <Link
          className="near-link"
          to={"/attraction/" + encodeURIComponent(p.id)}
          onClick={(e) => {
            if (
              !e.defaultPrevented &&
              e.button === 0 &&
              !e.shiftKey &&
              !e.ctrlKey &&
              !e.altKey &&
              !e.metaKey
            )
              save(p);
          }}
        >
          <div className="near-image">
            <OptimizedImage
              src={photo}
              alt={name(p)}
              width={320}
              height={320}
              loading="lazy"
              sizes="(max-width: 380px) 96px, 136px"
              cmsMaxWidth={640}
              className="h-full w-full overflow-hidden bg-muted [&_img]:h-full [&_img]:w-full [&_img]:object-cover"
              unavailableLabel={
                th ? "รูปภาพไม่พร้อมใช้งาน" : "Image unavailable"
              }
            />
            <span>{i + 1}</span>
          </div>
          <div className="near-copy">
            <p className="near-category">
              {localizedCategory(p.category, language)} ·{" "}
              {localizedProvince(p, language)}
            </p>
            <h3>{name(p)}</h3>
            {dist != null && (
              <p className="near-distance">
                <MapPin aria-hidden />
                {dist > 0 && dist < 0.1 ? "< 0.1" : dist.toFixed(1)}{" "}
                {th ? "กม." : "km"}
              </p>
            )}
            <span className="near-detail">
              {th ? "ดูรายละเอียด" : "View details"}
              <ArrowUpRight aria-hidden />
            </span>
          </div>
        </Link>
        <Button
          size="icon"
          variant="secondary"
          className="near-pin"
          aria-label={
            (preview
              ? th
                ? "จัดหมุดไว้กลางจอ"
                : "Center map on"
              : th
                ? "ดูบนแผนที่"
                : "Show on map") +
            " " +
            name(p)
          }
          onClick={() => openMap(p)}
        >
          <MapPinned aria-hidden />
        </Button>
        {credit &&
          (source && /^https?:\/\//i.test(source) ? (
            <a
              href={source}
              className="near-credit underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {attribution}
            </a>
          ) : (
            <p className="near-credit">{attribution}</p>
          ))}
      </article>
    );
  }
  return (
    <>
      <div className="near-bar">
        <div
          className="near-switch"
          role="group"
          aria-label={th ? "มุมมองสถานที่" : "Nearby view"}
        >
          <button type="button" aria-pressed={!mapped} onClick={showList}>
            <List aria-hidden />
            {th ? "รายการ" : "List"}
          </button>
          <button
            ref={mapButton}
            type="button"
            aria-pressed={mapped}
            onClick={() => openMap()}
          >
            <MapIcon aria-hidden />
            {th ? "แผนที่" : "Map"}
          </button>
        </div>
        <div className="near-summary" role="status">
          <strong>
            {more
              ? th
                ? "แสดง " + count + " แห่งแรก"
                : "First " + count + " places"
              : th
                ? "พบ " + count + " แห่ง"
                : count + " places found"}
          </strong>
          <span aria-hidden>
            {th
              ? "ใกล้สุดก่อน · ระยะเส้นตรงโดยประมาณ"
              : "Nearest first · Approx. straight-line distance"}
          </span>
          <span className="sr-only">
            {th
              ? `พบ ${count} สถานที่ในฐานข้อมูลภายใน ${radius} กม. (ไม่ใช่สถานที่ทั้งหมดในพื้นที่)`
              : `${count} catalogued places within ${radius} km (not all places in the area).`}
          </span>
          <span className="sr-only">
            {th
              ? "เรียงจากใกล้ที่สุด • ระยะทางเส้นตรงโดยประมาณ"
              : "Nearest first • Approximate straight-line distance"}
          </span>
        </div>
      </div>
      <div className={mapped ? "near-split" : ""}>
        <ul className="near-items" ref={list} data-testid="nearby-photo-cards">
          {places.map((p, i) => (
            <li key={p.id}>{card(p, i)}</li>
          ))}
        </ul>
        {mapped && (
          <div className="near-pane">
            <Suspense
              fallback={
                <div
                  className="near-canvas bg-muted motion-safe:animate-pulse"
                  role="status"
                >
                  {th ? "กำลังโหลดแผนที่…" : "Loading map…"}
                </div>
              }
            >
              <NearbyMap
                {...{ places, point, language }}
                activeId={active.id}
                mapRef={map}
                camera={camera}
                onSelect={openMap}
              />
            </Suspense>
            <div
              className="near-rail"
              onTouchStart={(e) => {
                const t = e.touches[0];
                touch.current =
                  e.touches.length === 1
                    ? { x: t.clientX, y: t.clientY }
                    : undefined;
              }}
              onTouchCancel={() => {
                touch.current = undefined;
              }}
              onTouchEnd={(e) => {
                const origin = touch.current;
                touch.current = undefined;
                if (!origin || !e.changedTouches.length) return;
                const t = e.changedTouches[0],
                  dx = t.clientX - origin.x;
                if (
                  Math.abs(dx) > 55 &&
                  Math.abs(dx) > Math.abs(t.clientY - origin.y)
                )
                  step(dx < 0 ? 1 : -1);
              }}
            >
              {card(active, index, true)}
              {count > 1 && (
                <div className="near-turn">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={th ? "สถานที่ก่อนหน้า" : "Previous place"}
                    onClick={() => step(-1)}
                  >
                    <ChevronLeft aria-hidden />
                  </Button>
                  <span>
                    {index + 1} / {count}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={th ? "สถานที่ถัดไป" : "Next place"}
                    onClick={() => step(1)}
                  >
                    <ChevronRight aria-hidden />
                  </Button>
                </div>
              )}
            </div>
            <span role="status" className="sr-only">
              {name(active)} · {index + 1} / {count}
            </span>
          </div>
        )}
      </div>
      {more && (
        <p className="near-privacy">
          {th
            ? "ยังมีสถานที่อื่นในรัศมีนี้ แสดงผลเฉพาะ " +
              count +
              " แห่งที่ใกล้ที่สุด"
            : "More places in this area. Showing the nearest " + count + "."}
        </p>
      )}
    </>
  );
}
