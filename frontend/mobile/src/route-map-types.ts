export type MapCoordinate = {
  latitude: number;
  longitude: number;
};

export type MapStop = {
  name: string;
  coordinate: MapCoordinate;
};

export type RouteMapCanvasProps = {
  stops: readonly MapStop[];
  activeRoute: readonly MapCoordinate[];
  onSelectStop: (name: string) => void;
  mapPaddingBottom?: number;
};
