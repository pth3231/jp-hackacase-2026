import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";

import type { MapCoordinate, RouteMapCanvasProps } from "./route-map-types";
import { color } from "./theme";

const bounds = { minLat: 36.43, maxLat: 36.6, minLng: 136.54, maxLng: 136.69 };

function project({ latitude, longitude }: MapCoordinate) {
  return {
    x: ((longitude - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 400,
    y: ((bounds.maxLat - latitude) / (bounds.maxLat - bounds.minLat)) * 800,
  };
}

export function RouteMapCanvas({ stops, activeRoute, onSelectStop }: RouteMapCanvasProps) {
  const route = activeRoute.map(project);
  const routePath = route.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");

  return (
    <View accessibilityLabel="Route map" accessible style={styles.canvas} testID="route-map">
      <Svg height="100%" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 800" width="100%">
        <Rect fill={color["map-land"]} height="800" width="400" />
        <Path
          d="M-50 600 C90 520 100 380 450 250"
          fill="none"
          stroke={color["map-water"]}
          strokeWidth="54"
        />
        <Path
          d="M-30 170 C120 220 230 130 430 170 M-20 440 C140 370 260 500 430 440 M150 -20 C180 180 130 520 190 820 M320 -20 C280 200 350 540 310 820"
          fill="none"
          stroke={color["map-road-edge"]}
          strokeWidth="15"
        />
        <Path
          d="M-30 170 C120 220 230 130 430 170 M-20 440 C140 370 260 500 430 440 M150 -20 C180 180 130 520 190 820 M320 -20 C280 200 350 540 310 820"
          fill="none"
          stroke={color["map-road"]}
          strokeWidth="10"
        />
        {routePath.length > 0 && (
          <Path
            d={routePath}
            fill="none"
            stroke={color.primary}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="8"
          />
        )}
        {stops.map((stop) => {
          const point = project(stop.coordinate);
          return (
            <Circle
              key={stop.name}
              cx={point.x}
              cy={point.y}
              fill={color.primary}
              onPress={() => {
                onSelectStop(stop.name);
              }}
              r="17"
              stroke={color.surface}
              strokeWidth="4"
            />
          );
        })}
        {stops.map((stop, index) => {
          const point = project(stop.coordinate);
          return (
            <SvgText
              key={stop.name}
              fill={color["on-primary"]}
              fontSize="14"
              fontWeight="700"
              onPress={() => {
                onSelectStop(stop.name);
              }}
              textAnchor="middle"
              x={point.x}
              y={point.y + 5}
            >
              {(index + 1).toString()}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { ...StyleSheet.absoluteFill, backgroundColor: color["map-land"] },
});
