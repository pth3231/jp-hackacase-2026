import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MapPin, Package, Route } from "lucide-react-native";

import type { Order } from "../../shared/shipment";
import type { Session } from "./api";
import { fetchDemoRoute } from "./api";
import { decodeGooglePolyline } from "./google-polyline";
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
import {
  nearestRouteSheetSnap,
  normalizeRouteSheetSnap,
  routeSheetSnapPoints,
  type RouteSheetSnap,
} from "./route-sheet";
import { ChipRow, EmptyState, FilterChip, ListRow, SearchInput } from "./ui";

const stops: readonly MapStop[] = [
  { name: "Shin-Kiba Cross-dock", coordinate: { latitude: 35.645, longitude: 139.826 } },
  { name: "Tachikawa Hub", coordinate: { latitude: 35.697, longitude: 139.414 } },
  { name: "Ome Base", coordinate: { latitude: 35.788, longitude: 139.276 } },
  { name: "Okutama Depot", coordinate: { latitude: 35.809, longitude: 139.097 } },
];

function formatDuration(value: string): string {
  const seconds = Number.parseFloat(value.endsWith("s") ? value.slice(0, -1) : "");
  if (!Number.isFinite(seconds)) return value;
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours > 0 ? `${hours} hr ${remainingMinutes} min` : `${minutes} min`;
}

function projectY(y: number, dy: number, velocity: number, min: number, max: number) {
  return Math.max(min, Math.min(max, y + dy + velocity * 160));
}

export function RouteMapScreen({
  apiUrl,
  session,
  orders,
  onOpen,
  covered,
}: {
  apiUrl: string;
  session: Session;
  orders: Order[];
  onOpen: (order: Order) => void;
  covered: boolean; // an open order hides the header and panel, not the map
}) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [activeOrderId, setActiveOrderId] = useState<string | null>(orders[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  const [snap, setSnap] = useState<RouteSheetSnap>("collapsed");
  const [height, setHeight] = useState(0);
  const [route, setRoute] = useState<MapCoordinate[]>([]);
  const [routeSummary, setRouteSummary] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(Platform.OS !== "web");
  const [translateY] = useState(() => new Animated.Value(10_000));
  const activeSnap = normalizeRouteSheetSnap(snap);
  const points = useMemo(() => routeSheetSnapPoints(height, insets.top), [height, insets.top]);
  const activeOrder = orders.find((order) => order.id === activeOrderId) ?? orders[0];
  const visibleOrders = orders.filter(
    (order) =>
      (!onlyActive || order.status !== "delivered") &&
      `${order.ref} ${order.from} ${order.to}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  useEffect(() => {
    if (Platform.OS === "web") return;
    let mounted = true;
    fetchDemoRoute(apiUrl, session.token)
      .then((result) => {
        const coordinates = decodeGooglePolyline(result.encoded_polyline);
        if (!mounted) return;
        setRoute(coordinates);
        setRouteSummary(
          `${(result.distance_meters / 1000).toFixed(1)} km · ${formatDuration(result.duration)}`,
        );
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        setRouteError(
          error instanceof Error ? error.message : "The road route could not be loaded.",
        );
      })
      .finally(() => {
        if (mounted) setLoadingRoute(false);
      });
    return () => {
      mounted = false;
    };
  }, [apiUrl, session.token]);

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
        useNativeDriver: Platform.OS !== "web",
      }).start();
    },
    [height, points, reducedMotion, translateY],
  );

  const panResponder = useMemo(() => {
    let dragStartY = points[activeSnap];
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        translateY.stopAnimation((value) => {
          dragStartY = value;
        });
      },
      onPanResponderMove: (_event, gesture) => {
        translateY.setValue(
          Math.max(points.full, Math.min(points.minimized, dragStartY + gesture.dy)),
        );
      },
      onPanResponderRelease: (_event, gesture) => {
        const projected = projectY(
          dragStartY,
          gesture.dy,
          gesture.vy,
          points.full,
          points.minimized,
        );
        moveToSnap(nearestRouteSheetSnap(projected, points));
      },
      onPanResponderTerminate: () => {
        moveToSnap(activeSnap);
      },
    });
  }, [activeSnap, moveToSnap, points, translateY]);

  const onLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setHeight(nextHeight);
    translateY.setValue(routeSheetSnapPoints(nextHeight, insets.top)[activeSnap]);
  };

  const selectStop = (name: string) => {
    const order = orders.find((candidate) => candidate.from === name || candidate.to === name);
    if (order) setActiveOrderId(order.id);
  };

  const snapOrder: RouteSheetSnap[] = ["minimized", "collapsed", "half", "full"];
  const snapValue = snapOrder.indexOf(activeSnap);
  const mapPaddingBottom = height > 0 ? height - points[activeSnap] + space.md : 0;

  return (
    <View onLayout={onLayout} style={styles.screen}>
      <RouteMapCanvas
        stops={stops}
        activeRoute={route}
        onSelectStop={selectStop}
        mapPaddingBottom={mapPaddingBottom}
      />
      <View
        pointerEvents="box-none"
        style={[styles.mapHeader, { top: insets.top + space.md }, covered && styles.hidden]}
      >
        <View style={styles.routeBadge}>
          <View style={styles.routeBadgeIcon}>
            <Route size={20} strokeWidth={2} color={color["primary-text"]} />
          </View>
          <View style={styles.routeBadgeCopy}>
            <Text style={[type.row, styles.routeTitle]}>Orders map</Text>
            <Text style={[type.meta, styles.routeMeta]}>
              {routeSummary ?? (loadingRoute ? "Finding the road route…" : "Route preview")}
            </Text>
          </View>
        </View>
        {loadingRoute && (
          <View style={styles.routeNotice}>
            <ActivityIndicator size="small" color={color["primary-text"]} />
            <Text style={[type.meta, styles.noticeText]}>Matching the route to roads</Text>
          </View>
        )}
        {routeError && (
          <View accessibilityRole="alert" style={[styles.routeNotice, styles.errorNotice]}>
            <Text style={[type.meta, styles.errorText]}>Road route unavailable: {routeError}</Text>
          </View>
        )}
      </View>

      <Animated.View
        style={[styles.sheet, { transform: [{ translateY }] }, covered && styles.hidden]}
        testID="route-orders-sheet"
      >
        {/* Not a Pressable: it would replace the drag handlers with its own. */}
        <View {...panResponder.panHandlers}>
          <View
            accessible
            accessibilityActions={[
              { name: "increment", label: "Expand order panel" },
              { name: "decrement", label: "Collapse order panel" },
            ]}
            accessibilityLabel="Drag order panel to resize"
            accessibilityRole="adjustable"
            accessibilityValue={{ min: 0, max: 3, now: snapValue }}
            onAccessibilityAction={(event) => {
              const change = event.nativeEvent.actionName === "increment" ? 1 : -1;
              moveToSnap(
                snapOrder[Math.max(0, Math.min(snapOrder.length - 1, snapValue + change))] ?? snap,
              );
            }}
            style={styles.dragHandle}
            testID="route-sheet-handle"
          >
            <View style={styles.grip} />
          </View>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeading}>
              <Text accessibilityRole="header" style={[type.heading, styles.sheetTitle]}>
                Orders
              </Text>
              <Text style={[type.meta, tabular, styles.sheetCount]}>
                {`${visibleOrders.length.toString()} shown · ${orders.filter((order) => order.status !== "delivered").length.toString()} active`}
              </Text>
            </View>
            {activeOrder && (
              <Text numberOfLines={1} style={[type.meta, styles.activeRoute]}>
                {activeOrder.from} → {activeOrder.to}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.search}>
          <SearchInput
            label="Search orders"
            placeholder="Search by ref or place"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
        </View>
        <View style={styles.filters}>
          <ChipRow label="Show me:">
            <FilterChip label="All" selected={!onlyActive} onPress={() => setOnlyActive(false)} />
            <FilterChip label="Active" selected={onlyActive} onPress={() => setOnlyActive(true)} />
          </ChipRow>
        </View>
        <View style={styles.listHeader}>
          <MapPin size={16} strokeWidth={1.8} color={color["primary-text"]} />
          <Text style={[type.meta, styles.listHint]}>Tap an order to open its details</Text>
        </View>
        <FlatList
          testID="route-orders-list"
          contentContainerStyle={{ paddingBottom: points[activeSnap] }}
          data={visibleOrders}
          keyExtractor={(order) => order.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              icon={Package}
              title="No orders match"
              body="Try a different search or clear the active filter."
            />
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
              title={`${order.ref} · ${order.to}`}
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
  routeNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    ...shadow.float,
  },
  errorNotice: { alignItems: "flex-start", borderWidth: 1, borderColor: color["danger-soft"] },
  noticeText: { color: color["primary-text"] },
  errorText: { color: color["danger-text"] },
  hidden: { display: "none" },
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
    gap: 2,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  sheetHeading: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  sheetTitle: { fontWeight: weight.semibold, color: color.fg },
  sheetCount: { color: color["fg-muted"] },
  activeRoute: { color: color["fg-muted"] },
  search: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  filters: {
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.border,
  },
  listHeader: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.border,
  },
  listHint: { color: color["fg-muted"] },
});
