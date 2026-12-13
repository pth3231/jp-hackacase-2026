import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import type { components } from "../../shared/api-types";
import { declareTrip, fetchHubs, fetchTrips, fetchVehicles } from "./api";
import { color, space, type, weight } from "./theme";
import { Button, ChipRow, Field, FilterChip } from "./ui";

type Schema = components["schemas"];
type Trip = Schema["DriverTripOut"];

const when = (at: string) =>
  new Date(at).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** A long list of chips: the label on its own line, the chips wrapping under it. */
function Choices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={[type.meta, styles.muted]}>{label}</Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

/** The driver's routes, and the form that declares a new one from hub points. */
export function DeclaredRoutes({ apiUrl, token }: { apiUrl: string; token: string }) {
  const [vehicles, setVehicles] = useState<Schema["DriverVehicleOut"][]>([]);
  const [hubs, setHubs] = useState<Schema["HubOut"][]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [vehicle, setVehicle] = useState("");
  const [stops, setStops] = useState<Schema["HubOut"][]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [direction, setDirection] = useState<Schema["Direction"]>("outbound");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([
      fetchVehicles(apiUrl, token),
      fetchHubs(apiUrl, token),
      fetchTrips(apiUrl, token),
    ]).then(
      ([v, h, t]) => {
        if (!live) return;
        setVehicles(v);
        setHubs(h);
        setTrips(t);
      },
      () => {
        if (live) setError("Could not load your routes.");
      },
    );
    return () => {
      live = false;
    };
  }, [apiUrl, token]);

  const truck = vehicles.find((v) => v.code === vehicle)?.kind === "truck";

  async function save() {
    if (
      !vehicle ||
      stops.length < 2 ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !/^\d\d:\d\d$/.test(time)
    )
      return setError("Choose a vehicle, at least two stops, a date and a start time.");
    setBusy(true);
    setError("");
    try {
      const made = await declareTrip(apiUrl, token, {
        vehicle,
        stops: stops.map((h) => h.code),
        departs_at: `${date}T${time}:00+09:00`,
        direction,
      });
      if (typeof made === "string") return setError(made);
      setTrips((old) => [made, ...old]);
      setStops([]);
    } catch {
      setError("Could not save the route. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={[type.heading, styles.title]}>
        Declare a route
      </Text>
      <Choices label="Vehicle">
        {vehicles.map((v) => (
          <FilterChip
            key={v.code}
            label={`${v.code} · ${v.zone}`}
            role="radio"
            selected={v.code === vehicle}
            onPress={() => {
              setVehicle(v.code);
              setStops([]);
            }}
          />
        ))}
      </Choices>
      <Choices label="Tap stops in order">
        {hubs
          .filter((h) => !truck || h.kind === "base")
          .map((h) => (
            <FilterChip
              key={h.code}
              label={h.name}
              selected={stops.some((s) => s.code === h.code)}
              onPress={() => setStops((old) => (old.at(-1)?.code === h.code ? old : [...old, h]))}
            />
          ))}
      </Choices>
      {stops.length > 0 && (
        <>
          <Text style={type.body}>{stops.map((h, i) => `${i + 1}. ${h.name}`).join(" → ")}</Text>
          <Button label="Clear stops" variant="ghost" onPress={() => setStops([])} />
        </>
      )}
      <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
      <Field label="Start time, Japan (HH:MM)" value={time} onChangeText={setTime} />
      <ChipRow label="Direction:">
        {(["outbound", "return"] as const).map((d) => (
          <FilterChip
            key={d}
            label={d}
            role="radio"
            selected={d === direction}
            onPress={() => setDirection(d)}
          />
        ))}
      </ChipRow>
      {error !== "" && (
        <Text accessibilityRole="alert" style={[type.body, styles.error]}>
          {error}
        </Text>
      )}
      <Button label="Save route" loading={busy} onPress={() => void save()} />

      <Text accessibilityRole="header" style={[type.heading, styles.title]}>
        My routes
      </Text>
      {trips.length === 0 && <Text style={[type.meta, styles.muted]}>No upcoming routes.</Text>}
      {trips.map((t) => (
        <View key={t.id} style={styles.trip}>
          <Text style={[type.body, styles.title]}>
            {t.vehicle} · {t.direction}
          </Text>
          {t.legs.map((leg) => (
            <View key={leg.departs_at + leg.from_name}>
              <Text style={type.body}>
                {leg.from_name} → {leg.to_name}
              </Text>
              <Text style={[type.meta, styles.muted]}>
                {when(leg.departs_at)} → {when(leg.arrives_at)}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.md, padding: space.md },
  group: { gap: space.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  title: { fontWeight: weight.semibold, color: color.fg },
  muted: { color: color["fg-muted"] },
  error: { color: color.danger },
  trip: {
    gap: space.xs,
    padding: space.md,
    borderWidth: 1,
    borderColor: color["border-strong"],
    borderRadius: space.md,
  },
});
