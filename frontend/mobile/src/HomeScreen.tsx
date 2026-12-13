import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Package, Route, User, Wallet } from "lucide-react-native";

import { orders, type Order } from "../../shared/shipment";
import type { Session } from "./api";
import { DetailScreen } from "./DetailScreen";
import { RouteMapScreen } from "./RouteMapScreen";
import { RouteManagementScreen } from "./RouteManagementScreen";
import { color, size, space, type, weight } from "./theme";
import { Button, EmptyState, TabBar, Toast, useToast, type TabSpec } from "./ui";

const tabs: TabSpec[] = [
  { id: "orders", label: "Orders", icon: Package },
  { id: "route", label: "Route", icon: Route },
  { id: "earnings", label: "Earnings", icon: Wallet },
  { id: "profile", label: "Profile", icon: User },
];

function Profile({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const insets = useSafeAreaInsets();
  const who = session.role === "delivery" ? "Driver" : "Shipper";
  return (
    <View style={[styles.profile, { paddingTop: insets.top + size.topbar }]}>
      <Text accessibilityRole="header" style={[type.title, styles.name]}>
        {session.name}
      </Text>
      <Text style={[type.body, styles.muted]}>{session.email}</Text>
      <Text style={[type.body, styles.muted]}>
        {session.carrier !== null ? `${who} · ${session.carrier}` : who}
      </Text>
      <Button variant="secondary" label="Sign out" onPress={onSignOut} />
    </View>
  );
}

/** The signed-in shell, as on the web: a body per tab, the tab bar, and the toast. */
export function HomeScreen({
  apiUrl,
  session,
  onSignOut,
}: {
  apiUrl: string;
  session: Session;
  onSignOut: () => void;
}) {
  const [tab, setTab] = useState("orders");
  const [open, setOpen] = useState<Order | null>(null);
  const { toast, show } = useToast();

  const body = (() => {
    if (tab === "orders")
      return (
        // The map stays mounted under the open order, so it does not reload or move.
        <View style={styles.fill}>
          <RouteMapScreen
            apiUrl={apiUrl}
            session={session}
            orders={orders}
            onOpen={setOpen}
            covered={open !== null}
          />
          {open && (
            <DetailScreen
              order={open}
              onBack={() => {
                setOpen(null);
              }}
              onDone={(m) => {
                show(m, "success");
              }}
            />
          )}
        </View>
      );
    if (tab === "route") return <RouteManagementScreen />;
    if (tab === "profile") return <Profile session={session} onSignOut={onSignOut} />;
    return (
      <View style={styles.fill}>
        <EmptyState
          icon={tab === "earnings" ? Wallet : Route}
          title="Nothing here yet"
          body="This section is coming soon."
        />
      </View>
    );
  })();

  return (
    <View style={styles.fill}>
      <View style={styles.fill}>{body}</View>
      <TabBar
        tabs={tabs}
        active={tab}
        onSelect={(id) => {
          setTab(id);
          setOpen(null);
        }}
      />
      <Toast toast={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.canvas },
  profile: { flex: 1, gap: space.lg, paddingHorizontal: space.xl, backgroundColor: color.canvas },
  name: { fontWeight: weight.bold, color: color.fg },
  muted: { color: color["fg-muted"] },
});
