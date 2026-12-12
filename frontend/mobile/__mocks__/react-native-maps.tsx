import type { ReactNode } from "react";
import { View } from "react-native";

export default function MapView({ children }: { children?: ReactNode }) {
  return <View testID="route-map">{children}</View>;
}

export function Marker() {
  return null;
}

export function Polyline() {
  return null;
}

export function UrlTile() {
  return null;
}
