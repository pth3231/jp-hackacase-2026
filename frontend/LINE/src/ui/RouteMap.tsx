/// <reference types="google.maps" />
import {
  AdvancedMarker,
  APIProvider,
  Map,
  Pin,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { useEffect, type ReactNode } from "react";

import type { ShipmentRoute } from "../shipments";
import { MapCanvas } from "./map";

/**
 * Google map with a shipment's stops and road route. Without a browser key (or before the route
 * arrives) it shows the drawn placeholder, passed as children.
 */
export function RouteMap({
  route,
  children,
}: {
  route: ShipmentRoute | null;
  children?: ReactNode;
}) {
  const key = import.meta.env["VITE_GOOGLE_MAPS_API_KEY"] as string | undefined;
  const first = route?.stops[0];
  if (!key || !route || !first) return <MapCanvas>{children}</MapCanvas>;
  const lats = route.stops.map((s) => s.lat);
  const lngs = route.stops.map((s) => s.lng);
  return (
    <div className="absolute inset-0 z-map">
      <APIProvider apiKey={key}>
        <Map
          // A new route gets a new map, so it is framed again.
          key={route.stops.map((s) => s.name).join()}
          mapId="DEMO_MAP_ID"
          disableDefaultUI
          gestureHandling="greedy"
          defaultBounds={{
            north: Math.max(...lats),
            south: Math.min(...lats),
            east: Math.max(...lngs),
            west: Math.min(...lngs),
            // Clear the header above and the sheet below.
            padding: { top: 100, right: 40, bottom: 440, left: 40 },
          }}
        >
          {route.stops.map((s, i) => (
            <AdvancedMarker key={`${s.name}-${i.toString()}`} position={s} title={s.name}>
              <Pin glyphText={(i + 1).toString()} />
            </AdvancedMarker>
          ))}
          {route.encoded_polyline && <Road path={route.encoded_polyline} />}
        </Map>
      </APIProvider>
    </div>
  );
}

function Road({ path }: { path: string }) {
  const map = useMap();
  const geometry = useMapsLibrary("geometry");
  useEffect(() => {
    if (!map || !geometry) return;
    const line = new google.maps.Polyline({
      map,
      path: geometry.encoding.decodePath(path),
      strokeColor: getComputedStyle(document.documentElement)
        .getPropertyValue("--color-primary")
        .trim(),
      strokeWeight: 5,
    });
    return () => {
      line.setMap(null);
    };
  }, [map, geometry, path]);
  return null;
}
