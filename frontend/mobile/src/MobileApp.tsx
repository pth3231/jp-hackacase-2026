import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { Session } from "./api";
import { AuthScreen } from "./AuthScreen";
import { HomeScreen } from "./HomeScreen";

// Everyone signs up (or in) first; drivers and shippers share this app.
export function MobileApp({
  apiUrl,
  timeoutMs,
}: {
  apiUrl: string;
  timeoutMs?: number | undefined;
}) {
  const [session, setSession] = useState<Session | null>(null);
  return (
    <SafeAreaProvider>
      {session ? (
        <HomeScreen
          apiUrl={apiUrl}
          session={session}
          onSignOut={() => {
            setSession(null);
          }}
        />
      ) : (
        <AuthScreen apiUrl={apiUrl} timeoutMs={timeoutMs} onSession={setSession} />
      )}
    </SafeAreaProvider>
  );
}
