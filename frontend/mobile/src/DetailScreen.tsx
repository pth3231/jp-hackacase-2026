import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Banknote, Clock, Phone, Ruler } from "lucide-react-native";

import { nextDriverAction, yen, type Order, type ShipmentStatus } from "../../shared/shipment";
import { color, size, space, type, weight } from "./theme";
import { Avatar, Button, Card, IconButton, StatStrip, StatusPill, TopBar } from "./ui";

export function DetailScreen({
  order,
  onBack,
  onDone,
}: {
  order: Order;
  onBack: () => void;
  onDone: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<ShipmentStatus>(order.status);
  const [busy, setBusy] = useState(false);
  const current = nextDriverAction(status);

  const advance = () => {
    if (!current) return;
    setBusy(true);
    // Stand-in for the scan/API round trip; resolves immediately in the demo (same as the web).
    queueMicrotask(() => {
      setBusy(false);
      onDone(current.toast);
      setStatus(current.next);
    });
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.screen, { paddingTop: insets.top + size.topbar }]}
    >
      <TopBar
        title={order.ref}
        leading={
          <IconButton label="Back to orders" onPress={onBack}>
            <ArrowLeft size={22} strokeWidth={1.75} color={color.fg} />
          </IconButton>
        }
      />
      <View pointerEvents="box-none" style={styles.bottom}>
        <Card>
          <View style={styles.head}>
            <Avatar name={order.to} large />
            <View style={styles.headText}>
              <Text numberOfLines={2} style={[type.heading, styles.to]}>
                {order.to}
              </Text>
              <Text numberOfLines={1} style={[type.meta, styles.from]}>
                {`From ${order.from}`}
              </Text>
            </View>
            <StatusPill status={status} />
          </View>
          <StatStrip
            items={[
              { icon: Clock, value: order.eta, label: "ETA" },
              { icon: Ruler, value: `${order.km.toFixed(1)} km`, label: "Distance" },
              { icon: Banknote, value: order.cod > 0 ? yen(order.cod) : "Prepaid", label: "COD" },
            ]}
          />
          <Text style={[type.row, styles.h3]}>Hand over at the pickup spot</Text>
          <Text style={[type.body, styles.p]}>Scan the parcel QR, then confirm.</Text>
          <View style={styles.call}>
            <Button
              variant="secondary"
              label="Call customer"
              icon={<Phone size={20} strokeWidth={1.75} color={color["primary-text"]} />}
            />
          </View>
        </Card>
        {current ? (
          <Button large loading={busy} label={current.label} onPress={advance} />
        ) : (
          <Button large disabled label="Delivered" />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, justifyContent: "flex-end" },
  bottom: { gap: space.md, paddingHorizontal: space.md, paddingBottom: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.lg },
  headText: { flex: 1, minWidth: 0 },
  to: { fontWeight: weight.semibold, color: color.fg },
  from: { color: color["fg-muted"] },
  h3: { marginTop: space.lg, fontWeight: weight.semibold, color: color.fg },
  p: { marginTop: space.xs, color: color["fg-muted"] },
  call: { marginTop: space.lg },
});
