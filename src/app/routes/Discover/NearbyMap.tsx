import { useEffect, useState, type MutableRefObject } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  CircleMarker,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { LocateFixed, Maximize2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { NearbyMapPlace } from "@/shared/utils/nearbyPlaces";
import type { Camera, Point } from "./NearbyResults";

interface Props {
  places: NearbyMapPlace[];
  point: Point;
  activeId: string;
  language: "th" | "en";
  mapRef: MutableRefObject<L.Map | null>;
  camera: MutableRefObject<Camera | undefined>;
  onSelect: (place: NearbyMapPlace) => void;
}

// Nearby returns at most 30 results. Group by screen distance at the current
// zoom, not by rounded GPS coordinates. Panning does not change membership.
function groupsAtZoom(places: NearbyMapPlace[], map: L.Map, zoom: number) {
  const groups: { anchor: L.Point; indices: number[] }[] = [];
  places.forEach((place, i) => {
    const pixel = map.project(place.coordinates, zoom);
    const group = groups.find((g) => g.anchor.distanceTo(pixel) < 46);
    if (group) group.indices.push(i);
    else groups.push({ anchor: pixel, indices: [i] });
  });
  return groups;
}

function Pins({ places, activeId, language, camera, onSelect }: Props) {
  const th = language === "th";
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const [nearest] = useState(() => places[0].coordinates);
  const [overlap, setOverlap] = useState<string[]>([]);
  const name = (p: NearbyMapPlace) => (th ? p.nameLocal || p.name : p.name);
  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
    moveend: () => {
      const { lat, lng } = map.getCenter();
      camera.current = { center: { lat, lng }, zoom: map.getZoom() };
    },
  });
  useEffect(() => {
    // On a small screen or in a rural area the nearest result can be off-screen.
    // Leave a previously saved or explicitly selected camera untouched.
    if (!camera.current && !map.getBounds().pad(-0.19).contains(nearest)) {
      map.fitBounds(L.latLngBounds([map.getCenter(), nearest]), {
        padding: [62, 60],
        maxZoom: 16,
        animate: false,
      });
    }
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      if (container.isConnected)
        map.invalidateSize({ animate: false, pan: false });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map, nearest, camera]);
  return (
    <>
      {groupsAtZoom(places, map, zoom).map(({ indices }) => {
        const i = indices[0],
          first = places[i],
          multi = indices.length > 1;
        const selected = indices.some((j) => places[j].id === activeId);
        const number = multi ? indices.length : i + 1;
        const label = multi
          ? number + (th ? " จุดใกล้กัน" : " nearby places")
          : number + " · " + name(first);
        // Only numbers enter the icon markup. User content stays in text attributes.
        const icon = L.divIcon({
          className:
            "near-marker" +
            (multi ? " group-pin" : "") +
            (selected ? " is-active" : ""),
          iconSize: [44, 44],
          iconAnchor: [22, 40],
          html: "<span aria-hidden='true'><b>" + number + "</b></span>",
        });
        function activate() {
          if (!multi) {
            onSelect(first);
            return;
          }
          if (zoom >= 17) {
            setOverlap(indices.map((j) => places[j].id));
            return;
          }
          map.setView(first.coordinates, Math.min(18, zoom + 2), {
            animate: false,
          });
        }
        return (
          <Marker
            key={first.id + ":" + label}
            title={label}
            alt={label}
            icon={icon}
            position={first.coordinates}
            zIndexOffset={selected ? 500 : 0}
            eventHandlers={{
              add: (e) => {
                const node = e.target.getElement();
                node?.setAttribute("aria-label", label);
              },
              click: activate,
              keydown: (e) => {
                if ([" ", "Enter"].includes(e.originalEvent.key)) {
                  L.DomEvent.stop(e.originalEvent);
                  activate();
                }
              },
            }}
          />
        );
      })}
      <Dialog
        open={overlap.length > 0}
        onOpenChange={(open) => {
          if (!open) setOverlap([]);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[80dvh] w-[94%] overflow-y-auto rounded-2xl [&>button]:min-h-11 [&>button]:min-w-11"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            map.getContainer().focus({ preventScroll: true });
          }}
        >
          <DialogTitle>{th ? "เลือกสถานที่" : "Choose a place"}</DialogTitle>
          {places
            .filter((p) => overlap.includes(p.id))
            .map((p) => (
              <Button
                className="h-auto min-h-11 whitespace-normal"
                variant="outline"
                key={p.id}
                onClick={() => {
                  setOverlap([]);
                  onSelect(p);
                }}
              >
                {name(p)}
              </Button>
            ))}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function NearbyMap(props: Props) {
  const { point, places, language, mapRef, camera } = props;
  const th = language === "th";
  const [tileError, setTileError] = useState(false);
  const [initial] = useState(
    () =>
      camera.current ?? {
        center: point,
        zoom:
          places[0].distanceKm! < 0.4
            ? 16
            : places[0].distanceKm! < 2
              ? 14
              : 11,
      }
  );
  function fit() {
    mapRef.current?.fitBounds(
      L.latLngBounds([point, ...places.map((p) => p.coordinates)]),
      { padding: [55, 58], maxZoom: 16, animate: false }
    );
  }
  return (
    <div className="near-map" data-mascot-avoid="">
      <div
        className="near-canvas"
        data-testid="nearby-results-map"
        role="region"
        aria-label={th ? "แผนที่ใกล้ฉัน" : "Nearby places map"}
      >
        <MapContainer
          className="h-full w-full"
          ref={mapRef}
          center={initial.center}
          zoom={initial.zoom}
          zoomControl={false}
          scrollWheelZoom={false}
          minZoom={5}
          maxZoom={18}
          zoomAnimation={false}
          fadeAnimation={false}
          markerZoomAnimation={false}
        >
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            eventHandlers={{ tileerror: () => setTileError(true) }}
          />
          <CircleMarker
            center={point}
            radius={8}
            pathOptions={{
              fillColor: "#175eea",
              fillOpacity: 1,
              color: "#fff",
              weight: 3,
            }}
          >
            <Tooltip>
              {th ? "ตำแหน่งโดยประมาณ" : "Approximate location"}
            </Tooltip>
          </CircleMarker>
          <Pins {...props} />
        </MapContainer>
        <Button
          variant="outline"
          size="icon"
          className="near-locate"
          aria-label={
            th ? "กลับตำแหน่งโดยประมาณ" : "Recenter on approximate location"
          }
          onClick={() =>
            mapRef.current?.setView(point, initial.zoom, { animate: false })
          }
        >
          <LocateFixed aria-hidden />
        </Button>
        <div className="near-controls">
          <Button
            variant="outline"
            size="icon"
            aria-label={th ? "ขยายแผนที่" : "Zoom in"}
            onClick={() => mapRef.current?.zoomIn()}
          >
            <Plus aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={th ? "ย่อแผนที่" : "Zoom out"}
            onClick={() => mapRef.current?.zoomOut()}
          >
            <Minus aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={th ? "ดูทุกจุดในผลลัพธ์" : "Fit all results"}
            onClick={fit}
          >
            <Maximize2 aria-hidden />
          </Button>
        </div>
      </div>
      <p className="near-privacy" role="status">
        {tileError
          ? th
            ? "โหลดพื้นแผนที่ไม่ครบ ยังเลือกสถานที่จากรายการได้"
            : "Map tiles unavailable. You can still use the list."
          : th
            ? "จุดสีน้ำเงินคือตำแหน่งโดยประมาณ · แตะกลุ่มเพื่อขยาย"
            : "Blue dot marks approximate location · Select a group to zoom"}
      </p>
    </div>
  );
}
