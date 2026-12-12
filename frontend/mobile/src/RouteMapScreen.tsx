import { useCallback, useMemo, useState } from "react";
import {
  Animated,
  FlatList,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown, ChevronUp, MapPin, Package, Route } from "lucide-react-native";

import type { Order } from "../../shared/shipment";
import {
  color,
  duration,
  easeOut,
  radius,
  shadow,
  size,
  space,
  tabular,
  type,
  weight,
} from "./theme";
import { useReducedMotion } from "./motion";
import { RouteMapCanvas } from "./RouteMapCanvas";
import type { MapCoordinate, MapStop } from "./route-map-types";
import { nearestRouteSheetSnap, routeSheetSnapPoints, type RouteSheetSnap } from "./route-sheet";
import { Button, IconButton, ListRow } from "./ui";

// The demo orders use fictional stop names, pinned to representative points around Kanazawa.
const stops: readonly MapStop[] = [
  { name: "Kanazawa Hub", coordinate: { latitude: 36.5781, longitude: 136.6488 } },
  { name: "Hakusan Pickup Spot", coordinate: { latitude: 36.5308, longitude: 136.5656 } },
  { name: "Nonoichi Locker", coordinate: { latitude: 36.5197, longitude: 136.6093 } },
  { name: "Tsurugi Depot", coordinate: { latitude: 36.4504, longitude: 136.6272 } },
];

function getStop(name: string): MapStop | undefined {
  return stops.find((stop) => stop.name === name);
}

function routeForOrder(order: Order | undefined): MapCoordinate[] {
  if (!order) return [];
  const from = getStop(order.from);
  const to = getStop(order.to);
  return from && to ? [from.coordinate, to.coordinate] : [];
}

function projectY(y: number, dy: number, velocity: number, min: number, max: number) {
  return Math.max(min, Math.min(max, y + dy + velocity * 160));
}

export function RouteMapScreen({
  orders,
  onOpen,
}: {
  orders: Order[];
  onOpen: (order: Order) => void;
}) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [activeOrderId, setActiveOrderId] = useState<string | null>(orders[0]?.id ?? null);
  const [snap, setSnap] = useState<RouteSheetSnap>("peek");
  const [height, setHeight] = useState(0);
  const [translateY] = useState(() => new Animated.Value(10_000));
  const points = useMemo(() => routeSheetSnapPoints(height, insets.top), [height, insets.top]);
  const activeOrder = orders.find((order) => order.id === activeOrderId) ?? orders[0];
  const activeRoute = routeForOrder(activeOrder);

  const moveToSnap = useCallback(
    (next: RouteSheetSnap) => {
      setSnap(next);
      if (height <= 0) return;
      if (reducedMotion) {
        translateY.setValue(points[next]);
        return;
      }
      Animated.timing(translateY, {
        toValue: points[next],
        duration: duration.sheet,
        easing: easeOut,
        useNativeDriver: true,
      }).start();
    },
    [height, points, reducedMotion, translateY],
  );

  const panResponder = useMemo(() => {
    let dragStartY = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        translateY.stopAnimation((value) => {
          dragStartY = value;
        });
      },
      onPanResponderMove: (_event, gesture) => {
        translateY.setValue(
          Math.max(points.full, Math.min(points.hidden, dragStartY + gesture.dy)),
        );
      },
      onPanResponderRelease: (_event, gesture) => {
        const projected = projectY(dragStartY, gesture.dy, gesture.vy, points.full, points.hidden);
        moveToSnap(nearestRouteSheetSnap(projected, points));
      },
      onPanResponderTerminate: () => {
        moveToSnap(snap);
      },
    });
  }, [moveToSnap, points, snap, translateY]);

  const onLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setHeight(nextHeight);
    translateY.setValue(routeSheetSnapPoints(nextHeight, insets.top)[snap]);
  };

  const selectStop = (name: string) => {
    const order = orders.find((candidate) => candidate.from === name || candidate.to === name);
    if (order) setActiveOrderId(order.id);
    if (snap === "hidden") moveToSnap("peek");
  };

  const panelTitle = snap === "peek" ? "Orders" : "Orders on your route";

  return (
    <View onLayout={onLayout} style={styles.screen}>
      <RouteMapCanvas stops={stops} activeRoute={activeRoute} onSelectStop={selectStop} />
      <View pointerEvents="box-none" style={[styles.mapHeader, { top: insets.top + space.md }]}>
        <View style={styles.routeBadge}>
          <View style={styles.routeBadgeIcon}>
            <Route size={20} strokeWidth={2} color={color["primary-text"]} />
          </View>
          <View style={styles.routeBadgeCopy}>
            <Text style={[type.row, styles.routeTitle]}>Kanazawa route</Text>
            <Text style={[type.meta, styles.routeMeta]}>
              {`${orders.length.toString()} orders · ${stops.length.toString()} stops`}
            </Text>
          </View>
        </View>
        {Platform.OS !== "web" && (
          <Text style={[type.caption, styles.attribution]}>© OpenStreetMap contributors</Text>
        )}
      </View>

      {snap === "hidden" && (
        <View style={styles.showPanel}>
          <Button
            full={false}
            icon={<ChevronUp size={20} strokeWidth={2} color={color["primary-text"]} />}
            label="Show orders"
            onPress={() => moveToSnap("peek")}
            variant="secondary"
          />
        </View>
      )}

      <Animated.View
        pointerEvents={snap === "hidden" ? "none" : "auto"}
        style={[styles.sheet, { transform: [{ translateY }] }]}
        testID="route-orders-sheet"
      >
        <Pressable
          {...panResponder.panHandlers}
          accessibilityLabel="Drag order panel to resize"
          accessibilityRole="button"
          onPress={() => moveToSnap(snap === "full" ? "peek" : "full")}
          style={styles.dragHandle}
          testID="route-sheet-handle"
        >
          <View style={styles.grip} />
        </Pressable>
        <View style={styles.sheetHeader}>
          <View style={styles.sheetHeading}>
            <Text accessibilityRole="header" style={[type.heading, styles.sheetTitle]}>
              {panelTitle}
            </Text>
            <Text style={[type.meta, tabular, styles.sheetCount]}>
              {`${orders.length.toString()} orders · ${orders.filter((order) => order.status !== "delivered").length.toString()} active`}
            </Text>
          </View>
          <IconButton label="Hide orders" onPress={() => moveToSnap("hidden")}>
            <ChevronDown size={22} strokeWidth={2} color={color["primary-text"]} />
          </IconButton>
          <IconButton
            label={snap === "full" ? "Collapse order panel" : "Expand order panel"}
            onPress={() => moveToSnap(snap === "full" ? "peek" : "full")}
          >
            {snap === "full" ? (
              <ChevronDown size={22} strokeWidth={2} color={color["primary-text"]} />
            ) : (
              <ChevronUp size={22} strokeWidth={2} color={color["primary-text"]} />
            )}
          </IconButton>
        </View>
        <View style={styles.listHeader}>
          <MapPin size={16} strokeWidth={1.8} color={color["primary-text"]} />
          <Text style={[type.meta, styles.listHint]}>Tap an order to open its details</Text>
        </View>
        <FlatList
          data={orders}
          keyExtractor={(order) => order.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.empty}>
              <Package size={22} strokeWidth={1.75} color={color["fg-muted"]} />
              <Text style={[type.body, styles.emptyCopy]}>No orders on this route.</Text>
            </View>
          }
          renderItem={({ item: order }) => (
            <ListRow
              avatarName={order.to}
              meta={`${order.from} → ${order.to}`}
              onPress={() => {
                setActiveOrderId(order.id);
                onOpen(order);
              }}
              status={order.status}
              title={order.ref}
              trailing={order.eta}
            />
          )}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden", backgroundColor: color["map-land"] },
  mapHeader: {
    position: "absolute",
    left: space.md,
    right: space.md,
    alignItems: "flex-start",
    gap: space.xs,
  },
  routeBadge: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    ...shadow.float,
  },
  routeBadgeIcon: {
    width: size.tap,
    height: size.tap,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: color["primary-soft"],
  },
  routeBadgeCopy: { gap: 2 },
  routeTitle: { fontWeight: weight.semibold, color: color.fg },
  routeMeta: { color: color["fg-muted"] },
  attribution: {
    marginLeft: space.xs,
    paddingVertical: 3,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
    overflow: "hidden",
    color: color.fg,
    backgroundColor: color.surface,
  },
  showPanel: {
    position: "absolute",
    left: space.md,
    bottom: space.md,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    ...shadow.float,
  },
  sheet: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: color.surface,
    ...shadow.sheet,
  },
  dragHandle: {
    minHeight: size.tap,
    alignItems: "center",
    justifyContent: "center",
  },
  grip: {
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color["border-strong"],
  },
  sheetHeader: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    paddingBottom: space.sm,
  },
  sheetHeading: { flex: 1, gap: 2 },
  sheetTitle: { fontWeight: weight.semibold, color: color.fg },
  sheetCount: { color: color["fg-muted"] },
  listHeader: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.border,
  },
  listHint: { color: color["fg-muted"] },
  empty: { alignItems: "center", gap: space.sm, padding: space.xl },
  emptyCopy: { color: color["fg-muted"] },
});
