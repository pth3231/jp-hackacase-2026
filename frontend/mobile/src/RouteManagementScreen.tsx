import { useEffect, useMemo, useState } from "react";
import { FlatList, Modal, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, ChevronDown, ChevronUp, MapPin, Package, Route } from "lucide-react-native";

import {
  defaultRouteDateRange,
  filterRoutes,
  toManagedRoute,
  type ManagedRoute,
  type ManagedRouteStatus,
  type RouteDateRange,
} from "./route-management";
import { fetchTrips } from "./api";
import { color, radius, shadow, size, space, tabular, type, weight } from "./theme";
import { Button, ChipRow, EmptyState, FilterChip, PressableScale, TopBar } from "./ui";

type DateField = keyof RouteDateRange;

function localDateValue(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromValue(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(Number.NaN);
  const [year = 2000, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day)
    return new Date(Number.NaN);
  return date;
}

function readableDate(value: string): string {
  const date = dateFromValue(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function RouteCard({
  route,
  expanded,
  onPress,
}: {
  route: ManagedRoute;
  expanded: boolean;
  onPress: () => void;
}) {
  const Icon = route.status === "open" ? Route : Package;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${route.title}, ${route.status} route`}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={(pressed) => [styles.routeCard, pressed && { backgroundColor: color.sunken }]}
    >
      <View style={styles.routeCardHeader}>
        <View style={styles.routeIcon}>
          <Icon size={20} strokeWidth={1.8} color={color["primary-text"]} />
        </View>
        <View style={styles.routeCardCopy}>
          <Text numberOfLines={1} style={[type.row, styles.routeTitle]}>
            {route.title}
          </Text>
          <Text style={[type.meta, tabular, styles.routeDate]}>{readableDate(route.date)}</Text>
        </View>
        <View
          style={[styles.statusPill, route.status === "open" ? styles.openPill : styles.donePill]}
        >
          <Text
            style={[
              type.caption,
              { fontWeight: weight.semibold },
              route.status === "open" ? styles.openText : styles.doneText,
            ]}
          >
            {route.status === "open" ? "Open" : "Finished"}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp size={18} color={color["fg-muted"]} />
        ) : (
          <ChevronDown size={18} color={color["fg-muted"]} />
        )}
      </View>
      <View style={styles.routeSummary}>
        <MapPin size={15} strokeWidth={1.8} color={color["fg-muted"]} />
        <Text numberOfLines={1} style={[type.meta, styles.muted]}>
          {route.from} → {route.to}
        </Text>
        <Text style={[type.meta, tabular, styles.distance]}>{route.km.toFixed(1)} km</Text>
      </View>
      {expanded && (
        <View style={styles.routeDetails}>
          <Text style={[type.meta, styles.detailLabel]}>Stops</Text>
          <Text style={[type.body, styles.detailValue]}>{route.stops.join("  ·  ")}</Text>
          <Text style={[type.meta, styles.detailLabel]}>Orders</Text>
          <Text style={[type.body, styles.detailValue]}>
            {route.orderRefs.length > 0 ? route.orderRefs.join(", ") : "No linked orders"}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

/** `source` is the signed-in driver; without one (another role) there is no history. */
export function RouteManagementScreen({ source }: { source?: { apiUrl: string; token: string } }) {
  const apiUrl = source?.apiUrl;
  const token = source?.token;
  const [history, setHistory] = useState<ManagedRoute[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (apiUrl === undefined || token === undefined) return;
    fetchTrips(apiUrl, token, 30)
      .then((trips) => {
        setHistory(trips.map((trip) => toManagedRoute(trip)));
      })
      .catch(() => {
        setFailed(true);
      });
  }, [apiUrl, token]);
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<ManagedRouteStatus>("open");
  const [range, setRange] = useState<RouteDateRange>(() => defaultRouteDateRange());
  const [datePicker, setDatePicker] = useState<DateField | null>(null);
  const [dateDraft, setDateDraft] = useState<Date>(() => dateFromValue(range.from));
  const [expandedRoute, setExpandedRoute] = useState<string | null>(null);
  const invalidDate =
    !Number.isFinite(dateFromValue(range.from).getTime()) ||
    !Number.isFinite(dateFromValue(range.to).getTime());
  const invalidRange = range.from > range.to;
  const routes = useMemo(
    () => (invalidDate || invalidRange ? [] : filterRoutes(history, status, range)),
    [history, invalidDate, invalidRange, range, status],
  );
  const rangeError = invalidRange
    ? "Start date must be on or before end date."
    : invalidDate
      ? "Enter dates in YYYY-MM-DD format."
      : null;

  const openDatePicker = (field: DateField) => {
    setDateDraft(dateFromValue(range[field]));
    setDatePicker(field);
  };
  const applyDate = (field: DateField, date: Date) => {
    setRange((current) => ({ ...current, [field]: localDateValue(date) }));
  };

  return (
    <View style={styles.screen}>
      <TopBar title="Routes" />
      <View style={[styles.sheet, { marginTop: insets.top + size.topbar }]}>
        <View style={styles.intro}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[type.heading, styles.title]}>
              Route history
            </Text>
            <Text style={[type.meta, styles.muted]}>Sample route activity</Text>
          </View>
          <View style={styles.filters}>
            <ChipRow label="Status:">
              <FilterChip
                label="Open"
                role="radio"
                selected={status === "open"}
                onPress={() => setStatus("open")}
              />
              <FilterChip
                label="Finished"
                role="radio"
                selected={status === "finished"}
                onPress={() => setStatus("finished")}
              />
            </ChipRow>
          </View>
          <View style={styles.dateRange}>
            <Text style={[type.meta, styles.dateRangeLabel]}>Date range</Text>
            <View style={styles.dateFields}>
              {(["from", "to"] as const).map((field) => (
                <View key={field} style={styles.dateField}>
                  <Text style={[type.caption, styles.dateFieldLabel]}>
                    {field === "from" ? "From" : "To"}
                  </Text>
                  {Platform.OS === "web" ? (
                    <TextInput
                      accessibilityLabel={`${field === "from" ? "From" : "To"} date`}
                      onChangeText={(value) =>
                        setRange((current) => ({ ...current, [field]: value }))
                      }
                      placeholder="YYYY-MM-DD"
                      style={styles.webDateInput}
                      value={range[field]}
                    />
                  ) : (
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={`${field === "from" ? "From" : "To"} date, ${readableDate(range[field])}`}
                      onPress={() => openDatePicker(field)}
                      style={styles.dateButton}
                    >
                      <CalendarDays size={16} color={color["primary-text"]} />
                      <Text style={[type.meta, tabular, styles.dateValue]}>
                        {readableDate(range[field])}
                      </Text>
                    </PressableScale>
                  )}
                </View>
              ))}
            </View>
          </View>
          {rangeError && (
            <Text accessibilityRole="alert" style={[type.meta, styles.rangeError]}>
              {rangeError}
            </Text>
          )}
        </View>
        <View style={styles.listHeading}>
          <Text style={[type.meta, { fontWeight: weight.semibold, color: color.fg }]}>
            {rangeError
              ? "No routes in this range"
              : `${routes.length.toString()} ${status} ${routes.length === 1 ? "route" : "routes"}`}
          </Text>
          <Text style={[type.caption, tabular, styles.muted]}>
            {range.from} – {range.to}
          </Text>
        </View>
        <FlatList
          data={routes}
          keyExtractor={(route) => route.id}
          contentContainerStyle={styles.routeList}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              icon={Route}
              title="No routes found"
              body={
                failed
                  ? "Your routes could not be loaded. Reopen this tab to try again."
                  : "Choose another status or widen the date range."
              }
            />
          }
          renderItem={({ item }) => (
            <RouteCard
              route={item}
              expanded={expandedRoute === item.id}
              onPress={() => setExpandedRoute((current) => (current === item.id ? null : item.id))}
            />
          )}
        />
      </View>
      {datePicker !== null && Platform.OS !== "web" && (
        <Modal animationType="fade" onRequestClose={() => setDatePicker(null)} transparent visible>
          <View style={styles.modalBackdrop}>
            <View style={styles.dateModal}>
              <Text accessibilityRole="header" style={[type.heading, styles.title]}>
                {datePicker === "from" ? "Start date" : "End date"}
              </Text>
              <DateTimePicker
                display={Platform.OS === "ios" ? "spinner" : "default"}
                {...(datePicker === "from" ? { maximumDate: dateFromValue(range.to) } : {})}
                {...(datePicker === "to" ? { minimumDate: dateFromValue(range.from) } : {})}
                mode="date"
                onChange={(event, date) => {
                  if (date) {
                    setDateDraft(date);
                    if (Platform.OS === "android" && event.type === "set") {
                      applyDate(datePicker, date);
                    }
                  }
                  if (Platform.OS === "android") setDatePicker(null);
                }}
                value={dateDraft}
              />
              {Platform.OS === "ios" && (
                <View style={styles.modalActions}>
                  <Button label="Cancel" onPress={() => setDatePicker(null)} variant="ghost" />
                  <Button
                    label="Apply date"
                    onPress={() => {
                      applyDate(datePicker, dateDraft);
                      setDatePicker(null);
                    }}
                  />
                </View>
              )}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  sheet: {
    flex: 1,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: color.surface,
    paddingTop: space.lg,
    ...shadow.sheet,
  },
  intro: { gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md },
  heading: { gap: 2 },
  title: { fontWeight: weight.semibold, color: color.fg },
  muted: { color: color["fg-muted"] },
  filters: { gap: space.sm },
  dateRange: { gap: space.xs },
  dateRangeLabel: { fontWeight: weight.semibold, color: color.fg },
  dateFields: { flexDirection: "row", gap: space.sm },
  dateField: { flex: 1, gap: space.xs },
  dateFieldLabel: { color: color["fg-muted"] },
  dateButton: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderWidth: 1,
    borderColor: color["border-strong"],
    borderRadius: radius.md,
    paddingHorizontal: space.sm,
    backgroundColor: color.surface,
  },
  dateValue: { color: color.fg },
  webDateInput: {
    minHeight: size.tap,
    borderWidth: 1,
    borderColor: color["border-strong"],
    borderRadius: radius.md,
    paddingHorizontal: space.sm,
    color: color.fg,
    backgroundColor: color.surface,
    fontSize: 14,
  },
  rangeError: { color: color["danger-text"] },
  listHeading: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.border,
  },
  routeList: { padding: space.md, gap: space.sm, paddingBottom: space.xl },
  routeCard: {
    gap: space.sm,
    padding: space.md,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
  },
  routeCardHeader: { flexDirection: "row", alignItems: "center", gap: space.sm },
  routeIcon: {
    width: size.tap,
    height: size.tap,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: color["primary-soft"],
  },
  routeCardCopy: { flex: 1, gap: 2 },
  routeTitle: { fontWeight: weight.semibold, color: color.fg },
  routeDate: { color: color["fg-muted"] },
  statusPill: { paddingVertical: 4, paddingHorizontal: space.sm, borderRadius: radius.pill },
  openPill: { backgroundColor: color["info-soft"] },
  donePill: { backgroundColor: color["success-soft"] },
  openText: { color: color["info-text"] },
  doneText: { color: color["success-text"] },
  routeSummary: { flexDirection: "row", alignItems: "center", gap: space.xs },
  distance: { marginLeft: "auto", color: color.fg },
  routeDetails: {
    gap: space.xs,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.border,
  },
  detailLabel: { fontWeight: weight.semibold, color: color["fg-muted"] },
  detailValue: { color: color.fg, paddingBottom: space.xs },
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    padding: space.lg,
    backgroundColor: "rgba(17, 24, 39, 0.42)",
  },
  dateModal: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: color.surface,
    ...shadow.float,
  },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
});
