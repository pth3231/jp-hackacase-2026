import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline, UrlTile } from "react-native-maps";

import type { RouteMapCanvasProps } from "./route-map-types";
import { color, radius, type, weight } from "./theme";

const tileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const initialRegion = {
  latitude: 36.525,
  longitude: 136.615,
  latitudeDelta: 0.22,
  longitudeDelta: 0.17,
};

export function RouteMapCanvas({ stops, activeRoute, onSelectStop }: RouteMapCanvasProps) {
  return (
    <MapView
      accessibilityLabel="Route map"
      initialRegion={initialRegion}
      mapType={Platform.OS === "android" ? "none" : "standard"}
      rotateEnabled={false}
      showsCompass={false}
      showsScale={false}
      style={StyleSheet.absoluteFill}
      testID="route-map"
      userInterfaceStyle="light"
    >
      <UrlTile
        maximumZ={19}
        shouldReplaceMapContent={Platform.OS === "ios"}
        tileCacheMaxAge={604800}
        tileSize={256}
        urlTemplate={tileUrl}
      />
      {activeRoute.length > 1 && (
        <Polyline coordinates={[...activeRoute]} strokeColor={color.primary} strokeWidth={6} />
      )}
      {stops.map((stop, index) => (
        <Marker
          key={stop.name}
          coordinate={stop.coordinate}
          onPress={() => {
            onSelectStop(stop.name);
          }}
          title={stop.name}
        >
          <View style={styles.marker}>
            <Text style={styles.markerNumber}>{(index + 1).toString()}</Text>
          </View>
        </Marker>
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({
  marker: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: color.primary,
    borderWidth: 3,
    borderColor: color.surface,
  },
  markerNumber: { ...type.meta, fontWeight: weight.bold, color: color["on-primary"] },
});
