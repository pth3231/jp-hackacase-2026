import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Clock, Ruler, Thermometer } from "lucide-react-native";

import { postScan, type Order } from "./api";
import { whereAmI } from "./location";
import { ScanScreen } from "./ScanScreen";
import { color, size, space, type, weight } from "./theme";
import { Avatar, Button, Card, IconButton, StatStrip, StatusPill, TopBar } from "./ui";

const actions = {
  pickup: "Scan to pick up",
  hub_in: "Scan hub drop-off",
  hub_out: "Scan hub pickup",
  delivery: "Scan to deliver",
} as const;

export function DetailScreen({
  apiUrl,
  token,
  order,
  onBack,
  onScanned,
}: {
  apiUrl: string;
  token: string;
  order: Order;
  onBack: () => void;
  onScanned: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [scanning, setScanning] = useState(false);
  const { nextStep, nextVehicle } = order;

  const verify = async (qr: string) => {
    if (!nextStep || !nextVehicle) return { ok: false as const, reason: "wrong_state" };
    const location = await whereAmI();
    const result = await postScan(apiUrl, token, {
      token: qr,
      step: nextStep,
      vehicle: nextVehicle,
      ...(location && { location }),
    });
    if (result.ok) {
      setScanning(false);
      onScanned();
    }
    return result;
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
            <StatusPill status={order.status} />
          </View>
          <StatStrip
            items={[
              { icon: Clock, value: order.eta, label: "ETA" },
              {
                icon: Ruler,
                value: `${order.size.toUpperCase()} × ${order.quantity.toString()}`,
                label: "Parcels",
              },
              { icon: Thermometer, value: order.zone, label: "Zone" },
            ]}
          />
          <Text style={[type.row, styles.h3]}>Hand over at the pickup spot</Text>
          <Text style={[type.body, styles.p]}>
            {`${order.from}, ${order.pickupAt}. Scan the parcel QR to record the handover.`}
          </Text>
          {scanning && <ScanScreen verifyScan={verify} />}
        </Card>
        {nextStep ? (
          <Button
            large
            label={scanning ? "Cancel scan" : actions[nextStep]}
            onPress={() => {
              setScanning(!scanning);
            }}
          />
        ) : (
          <Button large disabled label="Nothing to scan" />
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
});
