import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";

import { resolveApiUrl } from "./src/api-url";
import { MobileApp } from "./src/MobileApp";

// API address, in order: EXPO_PUBLIC_API_URL (inlined at build time); the machine running Metro
// (a phone on the same Wi-Fi reaches the API at the same host, port 8000); then a platform-local
// fallback for browser preview and Android emulator.
const metroHost = Constants.expoConfig?.hostUri?.split(":")[0];
const API_URL = resolveApiUrl(process.env["EXPO_PUBLIC_API_URL"], metroHost, Platform.OS === "web");

export default function App() {
  return (
    <>
      <MobileApp apiUrl={API_URL} />
      <StatusBar style="auto" />
    </>
  );
}
