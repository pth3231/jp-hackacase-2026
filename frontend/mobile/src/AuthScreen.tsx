import { useState } from "react";
import {
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { signIn, signUp, type Role, type Session } from "./api";
import { useReducedMotion } from "./motion";
import { color, duration, space, type, weight } from "./theme";
import { Button, Field, FilterChip } from "./ui";

export const CARRIERS = ["Asagiri Transport", "Hakusan Delivery", "Owner-driver"] as const;

/** The web's AuthGate, screen for screen: title, one-line intro, fields, primary action, mode link. */
export function AuthScreen({
  apiUrl,
  timeoutMs,
  onSession,
}: {
  apiUrl: string;
  timeoutMs?: number | undefined;
  onSession: (s: Session) => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [signup, setSignup] = useState(true);
  const [role, setRole] = useState<Role>("shipper");
  const [carrier, setCarrier] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Fields appearing or leaving ease instead of jumping.
  const settle = () => {
    if (!reduced)
      LayoutAnimation.configureNext({
        duration: duration.fade,
        create: { type: "easeInEaseOut", property: "opacity" },
        update: { type: "easeInEaseOut" },
        delete: { type: "easeInEaseOut", property: "opacity" },
      });
  };

  const submit = () => {
    if (signup && name.trim() === "") return setError("Enter your name.");
    if (signup && role === "delivery" && carrier === null) return setError("Choose your carrier.");
    setBusy(true);
    setError(null);
    const attempt = signup
      ? signUp(
          apiUrl,
          {
            role,
            display_name: name.trim(),
            email: email.trim(),
            password,
            ...(role === "delivery" && carrier !== null ? { carrier } : {}),
          },
          timeoutMs,
        )
      : signIn(apiUrl, email.trim(), password, timeoutMs);
    attempt.then(onSession).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl },
        ]}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[type.title, styles.title]}>
            {signup ? "Create your account" : "Sign in"}
          </Text>
          <Text style={[type.body, styles.intro]}>
            {signup ? "Sign up to book space on a truck." : "Welcome back."}
          </Text>
        </View>

        <View style={styles.form}>
          {signup && (
            <View style={styles.group}>
              <Text style={[type.meta, styles.label]}>I am a</Text>
              <View accessibilityRole="radiogroup" style={styles.chips}>
                <FilterChip
                  role="radio"
                  label="Shipper"
                  selected={role === "shipper"}
                  onPress={() => {
                    settle();
                    setRole("shipper");
                    setError(null);
                  }}
                />
                <FilterChip
                  role="radio"
                  label="Driver"
                  selected={role === "delivery"}
                  onPress={() => {
                    settle();
                    setRole("delivery");
                    setError(null);
                  }}
                />
              </View>
            </View>
          )}
          {signup && role === "delivery" && (
            <View style={styles.group}>
              <Text style={[type.meta, styles.label]}>Carrier</Text>
              <View accessibilityRole="radiogroup" style={styles.chips}>
                {CARRIERS.map((c) => (
                  <FilterChip
                    key={c}
                    role="radio"
                    label={c}
                    selected={carrier === c}
                    onPress={() => {
                      setCarrier(c);
                      setError(null);
                    }}
                  />
                ))}
              </View>
            </View>
          )}
          {signup && (
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              autoComplete="name"
              textContentType="name"
              maxLength={100}
              returnKeyType="next"
            />
          )}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={signup ? "new-password" : "current-password"}
            textContentType={signup ? "newPassword" : "password"}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {error !== null && (
            <Text role="alert" style={[type.meta, styles.error]}>
              {error}
            </Text>
          )}
          <Button
            large
            loading={busy}
            label={signup ? "Create account" : "Sign in"}
            onPress={submit}
          />
        </View>

        <Button
          variant="ghost"
          label={signup ? "I already have an account" : "Create a new account"}
          onPress={() => {
            settle();
            setSignup(!signup);
            setError(null);
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  content: { flexGrow: 1, justifyContent: "center", gap: space.xl, paddingHorizontal: space.xl },
  header: { gap: space.xs },
  title: { fontWeight: weight.bold, color: color.fg },
  intro: { color: color["fg-muted"] },
  form: { gap: space.lg },
  group: { gap: space.xs },
  label: { fontWeight: weight.semibold, color: color.fg },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  error: { color: color["danger-text"] },
});
