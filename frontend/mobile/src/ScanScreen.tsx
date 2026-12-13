import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { color, space, type } from "./theme";
import { Button } from "./ui";

export type ScanResult = { ok: true } | { ok: false; reason: string };

// The server verifies signature, window, driver, vehicle, state and replay; the app only relays the token.
export function ScanScreen({ verifyScan }: { verifyScan: (token: string) => Promise<ScanResult> }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<ScanResult | null>(null);
  // The camera reports the same code many times a second: one request until "Scan again".
  const busy = useRef(false);

  if (!permission?.granted) {
    void requestPermission();
    return <Text>Camera permission required</Text>;
  }

  const onScan = ({ data }: { data: string }) => {
    if (busy.current) return;
    busy.current = true;
    verifyScan(data)
      .then(setResult)
      .catch(() => {
        setResult({ ok: false, reason: "network_error" });
      });
  };

  return (
    <View style={styles.box}>
      <CameraView
        style={styles.camera}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={onScan}
      />
      {result?.ok === true && <Text style={[type.body, styles.text]}>Scan accepted</Text>}
      {result?.ok === false && (
        <Text role="alert" style={[type.body, styles.text]}>
          Rejected:{" "}
          {result.reason === "not_yet_valid"
            ? "too early, this code opens 24 hours before departure"
            : result.reason}
        </Text>
      )}
      {result && (
        <Button
          variant="secondary"
          label="Scan again"
          onPress={() => {
            busy.current = false;
            setResult(null);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.md },
  camera: { width: "100%", aspectRatio: 1 },
  text: { color: color.fg },
});
