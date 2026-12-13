import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Package, Route, User, Wallet } from "lucide-react-native";

import { fetchDriverShipments, type Order, type Session } from "./api";
import { DetailScreen } from "./DetailScreen";
import { RouteMapScreen } from "./RouteMapScreen";
import { DeclaredRoutes } from "./DeclaredRoutes";
import { RouteManagementScreen } from "./RouteManagementScreen";
import { color, size, space, type, weight } from "./theme";
import { Button, EmptyState, TabBar, Toast, useToast, type TabSpec } from "./ui";

// How often the driver's list is re-read, so new bookings appear without a restart.
const REFRESH_MS = 10_000;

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

/** Route history, or (one tap away) the driver's own routes and the form to declare one. */
function RouteTab({ apiUrl, token }: { apiUrl: string; token: string }) {
  const insets = useSafeAreaInsets();
  const [mine, setMine] = useState(false);
  if (!mine)
    return (
      <View style={styles.fill}>
        <RouteManagementScreen source={{ apiUrl, token }} />
        <View style={styles.fab}>
          <Button label="My routes" full={false} onPress={() => setMine(true)} />
        </View>
      </View>
    );
  return (
    <ScrollView
      style={[styles.fill, { marginTop: insets.top }]}
      keyboardShouldPersistTaps="handled"
    >
      <Button label="Back to history" variant="ghost" onPress={() => setMine(false)} />
      <DeclaredRoutes apiUrl={apiUrl} token={token} />
    </ScrollView>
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
  const [openId, setOpenId] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const { toast, show } = useToast();
  const open = orders.find((o) => o.id === openId);

  const load = useCallback(() => {
    if (session.role !== "delivery") return;
    fetchDriverShipments(apiUrl, session.token)
      .then(setOrders)
      .catch(() => {
        show("Could not load your shipments.", "danger");
      });
  }, [apiUrl, session, show]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [load]);

  const body = (() => {
    if (tab === "orders")
      return (
        // The map stays mounted under the open order, so it does not reload or move.
        <View style={styles.fill}>
          <RouteMapScreen
            apiUrl={apiUrl}
            session={session}
            orders={orders}
            onOpen={(o) => {
              setOpenId(o.id);
            }}
            covered={open !== undefined}
          />
          {open && (
            <DetailScreen
              apiUrl={apiUrl}
              token={session.token}
              order={open}
              onBack={() => {
                setOpenId(null);
              }}
              onScanned={() => {
                show("Scan accepted", "success");
                load();
              }}
            />
          )}
        </View>
      );
    if (tab === "route")
      return session.role === "delivery" ? (
        <RouteTab apiUrl={apiUrl} token={session.token} />
      ) : (
        <RouteManagementScreen />
      );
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
          setOpenId(null);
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
  fab: { position: "absolute", right: space.lg, bottom: space.lg },
});
