import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";

import { MobileApp } from "./src/MobileApp";

// API address, in order: EXPO_PUBLIC_API_URL (inlined at build time); the machine running Metro
// (a phone on the same Wi-Fi reaches the API at the same host, port 8000); the Android emulator's
// alias for the host.
const metroHost = Constants.expoConfig?.hostUri?.split(":")[0];
const API_URL =
  process.env["EXPO_PUBLIC_API_URL"] ??
  (metroHost ? `http://${metroHost}:8000` : "http://10.0.2.2:8000");

export default function App() {
  return (
    <>
      <MobileApp apiUrl={API_URL} />
      <StatusBar style="auto" />
    </>
  );
}
