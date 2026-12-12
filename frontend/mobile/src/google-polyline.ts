import type { MapCoordinate } from "./route-map-types";

const invalidGeometry = () => new Error("Invalid route geometry");

export function decodeGooglePolyline(encoded: string): MapCoordinate[] {
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  const coordinates: MapCoordinate[] = [];

  const readDelta = (): number => {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do {
      if (index >= encoded.length || shift > 30) throw invalidGeometry();
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      if (byte < 0 || byte > 63) throw invalidGeometry();
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    return result & 1 ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    latitude += readDelta();
    longitude += readDelta();
    const coordinate = { latitude: latitude / 100_000, longitude: longitude / 100_000 };
    if (
      coordinate.latitude < -90 ||
      coordinate.latitude > 90 ||
      coordinate.longitude < -180 ||
      coordinate.longitude > 180
    ) {
      throw invalidGeometry();
    }
    coordinates.push(coordinate);
  }

  if (coordinates.length < 2) throw invalidGeometry();
  return coordinates;
}
