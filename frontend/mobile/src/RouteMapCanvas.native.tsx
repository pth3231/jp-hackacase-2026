import { Platform, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";

import type { RouteMapCanvasProps } from "./route-map-types";
import { color, radius, type, weight } from "./theme";

const initialRegion = {
  latitude: 36.525,
  longitude: 136.615,
  latitudeDelta: 0.22,
  longitudeDelta: 0.17,
};

export function RouteMapCanvas({
  stops,
  activeRoute,
  onSelectStop,
  mapPaddingBottom = 0,
}: RouteMapCanvasProps) {
  const useGoogleMaps =
    Platform.OS === "android" ||
    (Platform.OS === "ios" && Constants.expoConfig?.extra?.googleMapsIosConfigured === true);
  return (
    <MapView
      accessibilityLabel="Route map"
      initialRegion={initialRegion}
      mapPadding={{ top: 0, right: 0, bottom: mapPaddingBottom, left: 0 }}
      {...(useGoogleMaps ? { provider: PROVIDER_GOOGLE } : {})}
      rotateEnabled={false}
      showsCompass={false}
      showsScale={false}
      style={StyleSheet.absoluteFill}
      testID="route-map"
      userInterfaceStyle="light"
    >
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
