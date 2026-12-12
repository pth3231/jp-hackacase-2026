import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { Text, View } from "react-native";

export type ScanResult = { ok: true } | { ok: false; reason: string };

// The server verifies signature, window, driver, vehicle, state and replay; the app only relays the token.
export function ScanScreen({ verifyScan }: { verifyScan: (token: string) => Promise<ScanResult> }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<ScanResult | null>(null);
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
      })
      .finally(() => {
        busy.current = false;
      });
  };

  return (
    <View>
      <CameraView barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onScan} />
      {result?.ok === true && <Text>Scan accepted</Text>}
      {result?.ok === false && <Text role="alert">Rejected: {result.reason}</Text>}
    </View>
  );
}
