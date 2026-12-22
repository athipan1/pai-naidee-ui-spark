import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
import type { SearchResult } from "@/shared/types/search";
import { parsePlaceCoordinates } from "@/shared/utils/placeDetail";
export const markerIcon = L.icon({
  iconUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
export const THAILAND_CENTER: [number, number] = [15.87, 100.99];
export function hasValidCoordinates(place: Pick<SearchResult, "coordinates" | "location">): boolean {
  return parsePlaceCoordinates(place.coordinates ?? place.location) !== null;
}

export function MapBounds({
  places,
  target,
  zoom,
}: {
  places: Pick<SearchResult, "coordinates" | "location">[];
  target?: [number, number];
  zoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    let active = true;
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      // A notification may already be queued when React removes the map.
      if (active && container.isConnected) map.invalidateSize({ animate: false, pan: false });
    });
    observer.observe(container);
    return () => {
      active = false;
      observer.disconnect();
      if (container.isConnected) map.stop();
    };
  }, [map]);
  useEffect(() => {
    if (target) map.setView(target, zoom ?? 6, { animate: false });
    else if (places.length)
      map.fitBounds(
        L.latLngBounds(
          places.map((place) => {
            const coords = place.coordinates ?? place.location!;
            return [coords.lat, coords.lng] as [number, number];
          })
        ),
        { padding: [35, 35], maxZoom: 13, animate: false }
      );
    else map.setView(THAILAND_CENTER, 6);
  }, [map, places, target?.[0], target?.[1], zoom]);
  return null;
}
