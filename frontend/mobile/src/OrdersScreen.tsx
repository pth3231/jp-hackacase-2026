import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, ChevronDown, Package, SlidersHorizontal } from "lucide-react-native";

import { type Order } from "../../shared/shipment";
import { color, radius, shadow, size, space, tabular, type, weight } from "./theme";
import {
  ChipRow,
  EmptyState,
  FilterChip,
  IconButton,
  ListRow,
  PressableScale,
  SearchInput,
  TopBar,
} from "./ui";

/** Inert on the web too (sorting and filters come with real data); kept so the two screens match. */
function ChipButton({ label, icon }: { label: string; icon: "sort" | "filters" }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(pressed) => [styles.ghostChip, pressed && { backgroundColor: color.sunken }]}
    >
      {icon === "filters" && <SlidersHorizontal size={16} strokeWidth={1.75} color={color.fg} />}
      <Text style={[type.meta, { fontWeight: weight.semibold, color: color.fg }]}>{label}</Text>
      {icon === "sort" && <ChevronDown size={16} strokeWidth={1.75} color={color.fg} />}
    </PressableScale>
  );
}

export function OrdersScreen({ orders, onOpen }: { orders: Order[]; onOpen: (o: Order) => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  const shown = orders.filter(
    (o) =>
      (!onlyActive || o.status !== "delivered") &&
      `${o.ref} ${o.from} ${o.to}`.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <View style={styles.screen}>
      <TopBar
        title="Today"
        trailing={
          <IconButton label="Notifications">
            <Bell size={22} strokeWidth={1.75} color={color.fg} />
          </IconButton>
        }
      />
      <View style={[styles.sheet, { marginTop: insets.top + size.topbar }]}>
        <View style={styles.header}>
          <View style={styles.headline}>
            <Text style={[type.heading, { fontWeight: weight.semibold, color: color.fg }]}>
              Orders
            </Text>
            <Text style={[type.meta, tabular, { color: color["fg-muted"] }]}>
              {`${shown.length.toString()} shown`}
            </Text>
          </View>
          <SearchInput
            label="Search orders"
            placeholder="Search by ref or place"
            value={q}
            onChangeText={setQ}
            returnKeyType="search"
          />
        </View>
        <View style={styles.filters}>
          <ChipRow label="Show me:">
            <FilterChip
              label="All"
              selected={!onlyActive}
              onPress={() => {
                setOnlyActive(false);
              }}
            />
            <FilterChip
              label="Active"
              selected={onlyActive}
              onPress={() => {
                setOnlyActive(true);
              }}
            />
          </ChipRow>
          <ChipRow label="Sort by:">
            <ChipButton label="ETA" icon="sort" />
            <ChipButton label="Filters" icon="filters" />
          </ChipRow>
        </View>
        <FlatList
          data={shown}
          keyExtractor={(o) => o.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: space.xl }}
          ListEmptyComponent={
            <EmptyState
              icon={Package}
              title="No orders match"
              body="Try a different search or clear the filter."
            />
          }
          renderItem={({ item: o }) => (
            <ListRow
              avatarName={o.to}
              title={`${o.ref} · ${o.to}`}
              meta={`${o.km.toFixed(1)} km`}
              status={o.status}
              trailing={o.eta}
              onPress={() => {
                onOpen(o);
              }}
            />
          )}
        />
      </View>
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
  header: { gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md },
  headline: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  filters: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  ghostChip: {
    minHeight: size.tap,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: color["border-strong"],
    borderRadius: radius.md,
    backgroundColor: color.surface,
    paddingHorizontal: 14,
  },
});
