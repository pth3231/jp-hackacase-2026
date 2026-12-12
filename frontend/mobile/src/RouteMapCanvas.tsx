import { StyleSheet, Text, View } from "react-native";
import { MapPinned } from "lucide-react-native";

import type { RouteMapCanvasProps } from "./route-map-types";
import { color, space, type, weight } from "./theme";

export function RouteMapCanvas(_props: RouteMapCanvasProps) {
  return (
    <View
      accessibilityLabel="Google Maps road view is available in the Android and iOS app"
      accessible
      style={styles.canvas}
      testID="route-map"
    >
      <View style={styles.notice}>
        <MapPinned size={28} color={color["primary-text"]} />
        <Text style={[type.row, styles.title]}>Google Maps road view</Text>
        <Text style={[type.meta, styles.copy]}>
          Open kaeribin on Android or iOS to see the route on the live map.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
    backgroundColor: color["map-land"],
  },
  notice: {
    maxWidth: 320,
    alignItems: "center",
    gap: space.sm,
    padding: space.xl,
    borderRadius: 20,
    backgroundColor: color.surface,
  },
  title: { fontWeight: weight.semibold, color: color.fg },
  copy: { textAlign: "center", color: color["fg-muted"] },
});
