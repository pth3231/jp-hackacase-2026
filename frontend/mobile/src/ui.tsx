import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Navigation,
  Package,
  Search,
  Truck,
  type LucideIcon,
} from "lucide-react-native";

import { statusLabel, statusTone, type ShipmentStatus, type Tone } from "../../shared/shipment";
import { useReducedMotion } from "./motion";
import {
  color,
  duration,
  easeOut,
  radius,
  shadow,
  size,
  space,
  tabular,
  type,
  weight,
} from "./theme";

/** Active:scale-[0.98] on the web: the control sinks slightly under the finger. */
export function PressableScale({
  children,
  style,
  wrapStyle,
  ...rest
}: Omit<PressableProps, "style" | "children"> & {
  children: ReactNode | ((pressed: boolean) => ReactNode);
  style?: StyleProp<ViewStyle> | ((pressed: boolean) => StyleProp<ViewStyle>);
  wrapStyle?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [pressed, setPressed] = useState(false);
  const to = (v: number) => {
    if (reduced) return;
    Animated.timing(scale, {
      toValue: v,
      duration: duration.press,
      easing: easeOut,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  };
  return (
    <Pressable
      {...rest}
      style={wrapStyle}
      onPressIn={(e) => {
        setPressed(true);
        to(0.98);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        to(1);
        rest.onPressOut?.(e);
      }}
    >
      <Animated.View
        style={[typeof style === "function" ? style(pressed) : style, { transform: [{ scale }] }]}
      >
        {typeof children === "function" ? children(pressed) : children}
      </Animated.View>
    </Pressable>
  );
}

// ---------- Button ----------
type ButtonVariant = "primary" | "secondary" | "ghost";
const surface: Record<ButtonVariant, { bg: string; pressed: string; fg: string }> = {
  primary: { bg: color.primary, pressed: color["primary-pressed"], fg: color["on-primary"] },
  secondary: { bg: color["primary-soft"], pressed: color["blue-100"], fg: color["primary-text"] },
  ghost: { bg: "transparent", pressed: color["primary-soft"], fg: color["primary-text"] },
};

export function Button({
  label,
  onPress,
  variant = "primary",
  large = false,
  full = true,
  loading = false,
  disabled = false,
  icon,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  large?: boolean;
  full?: boolean;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const off = disabled || loading;
  const s = surface[variant];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: off }}
      disabled={off}
      onPress={onPress}
      wrapStyle={full ? styles.stretch : undefined}
      style={(pressed) => [
        styles.button,
        large ? styles.buttonLg : styles.buttonMd,
        { backgroundColor: disabled ? color.sunken : pressed ? s.pressed : s.bg },
      ]}
    >
      {loading ? <ActivityIndicator color={s.fg} /> : icon}
      <Text
        style={[
          large ? type.row : type.body,
          { fontWeight: weight.semibold, color: disabled ? color["fg-muted"] : s.fg },
        ]}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export function IconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={(pressed) => [styles.iconButton, pressed && { backgroundColor: color.sunken }]}
    >
      {children}
    </PressableScale>
  );
}

// ---------- Inputs ----------
/** h-12 sunken field; on focus it lifts to the surface colour with a primary border. */
function InputBox({
  trailing,
  invalidLabel,
  ...input
}: Omit<TextInputProps, "style"> & { trailing?: ReactNode; invalidLabel: string }) {
  const [focused, setFocused] = useState(false);
  const [f] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(f, {
      toValue: focused ? 1 : 0,
      duration: duration.field,
      easing: easeOut,
      useNativeDriver: false,
    }).start();
  }, [f, focused]);
  const borderColor = f.interpolate({
    inputRange: [0, 1],
    outputRange: ["transparent", color.primary],
  });
  const backgroundColor = f.interpolate({
    inputRange: [0, 1],
    outputRange: [color.sunken, color.surface],
  });
  return (
    <Animated.View style={[styles.input, { borderColor, backgroundColor }]}>
      <TextInput
        {...input}
        accessibilityLabel={invalidLabel}
        placeholderTextColor={color["fg-muted"]}
        selectionColor={color.primary}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={styles.inputText}
      />
      {trailing}
    </Animated.View>
  );
}

export function Field({ label, ...input }: Omit<TextInputProps, "style"> & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={[type.meta, styles.fieldLabel]}>{label}</Text>
      <InputBox {...input} invalidLabel={label} />
    </View>
  );
}

export function SearchInput({
  label,
  ...input
}: Omit<TextInputProps, "style"> & { label: string }) {
  return (
    <InputBox
      {...input}
      invalidLabel={label}
      trailing={
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Search size={20} strokeWidth={1.75} color={color["fg-muted"]} />
        </View>
      }
    />
  );
}

// ---------- Chips ----------
export function FilterChip({
  label,
  selected,
  onPress,
  role = "button",
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role?: "button" | "radio";
}) {
  return (
    <PressableScale
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === "radio" ? { checked: selected } : { selected }}
      onPress={onPress}
      style={(pressed) => [
        styles.chip,
        selected
          ? { borderColor: color.primary, backgroundColor: color["primary-soft"] }
          : {
              borderColor: color["border-strong"],
              backgroundColor: pressed ? color.sunken : color.surface,
            },
      ]}
    >
      <Text
        style={[
          type.meta,
          { fontWeight: weight.semibold, color: selected ? color["primary-text"] : color.fg },
        ]}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

/** "Show me: [chip] [chip]" */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.chipRow}>
      <Text style={[type.meta, { fontWeight: weight.semibold, color: color["fg-muted"] }]}>
        {label}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

// ---------- Content ----------
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, large ? styles.avatarLg : styles.avatarMd]}
    >
      <Text
        style={[large ? type.row : type.meta, { fontWeight: weight.semibold }, styles.avatarText]}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

export const toneText: Record<Tone, string> = {
  neutral: color["fg-muted"],
  info: color["info-text"],
  success: color["success-text"],
  warning: color["warning-text"],
  danger: color["danger-text"],
};
const toneSoft: Record<Tone, string> = {
  neutral: color.sunken,
  info: color["info-soft"],
  success: color["success-soft"],
  warning: color["warning-soft"],
  danger: color["danger-soft"],
};
const toneIcon: Record<Tone, LucideIcon> = {
  neutral: Package,
  info: Truck,
  success: CircleCheck,
  warning: Clock,
  danger: CircleAlert,
};

export function StatusPill({ status }: { status: ShipmentStatus }) {
  const tone = statusTone(status);
  const Icon = toneIcon[tone];
  return (
    <View style={[styles.pill, { backgroundColor: toneSoft[tone] }]}>
      <Icon size={14} strokeWidth={2} color={toneText[tone]} />
      <Text style={[type.meta, { fontWeight: weight.semibold, color: toneText[tone] }]}>
        {statusLabel(status)}
      </Text>
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function ListRow({
  title,
  meta,
  status,
  trailing,
  avatarName,
  onPress,
}: {
  title: string;
  meta: string;
  status: ShipmentStatus;
  trailing: string;
  avatarName: string;
  onPress: () => void;
}) {
  const tone = statusTone(status);
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      style={(pressed) => [styles.row, pressed && { backgroundColor: color.sunken }]}
    >
      <Avatar name={avatarName} />
      <View style={styles.rowBody}>
        <Text
          numberOfLines={1}
          style={[type.row, { fontWeight: weight.semibold, color: color.fg }]}
        >
          {title}
        </Text>
        <Text numberOfLines={1} style={[type.meta, tabular, { color: color["fg-muted"] }]}>
          {meta}
          {" • "}
          <Text style={{ fontWeight: weight.semibold, color: toneText[tone] }}>
            {statusLabel(status)}
          </Text>
        </Text>
      </View>
      <Text style={[type.meta, tabular, { fontWeight: weight.semibold, color: color.fg }]}>
        {trailing}
      </Text>
    </PressableScale>
  );
}

export function StatStrip({
  items,
}: {
  items: { icon: LucideIcon; value: string; label: string }[];
}) {
  return (
    <View style={styles.strip}>
      {items.map(({ icon: Icon, value, label }, i) => (
        <View key={label} style={[styles.stat, i > 0 && styles.statDivider]}>
          <Icon size={20} strokeWidth={1.75} color={color["primary-text"]} />
          <Text style={[type.row, tabular, { fontWeight: weight.semibold, color: color.fg }]}>
            {value}
          </Text>
          <Text style={[type.caption, { color: color["fg-muted"] }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon size={24} strokeWidth={1.75} color={color["primary-text"]} />
      </View>
      <Text style={[type.heading, { fontWeight: weight.semibold, color: color.fg }]}>{title}</Text>
      <Text style={[type.body, styles.centered, { color: color["fg-muted"] }]}>{body}</Text>
    </View>
  );
}

// ---------- Bars ----------
/** Floating app bar: a card on top of the screen, as on the web. */
export function TopBar({
  title,
  leading,
  trailing,
}: {
  title: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[styles.topbarWrap, { paddingTop: insets.top + size.inset }]}
    >
      <View style={styles.topbar}>
        {leading}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[type.heading, styles.topbarTitle]}
        >
          {title}
        </Text>
        {trailing}
      </View>
    </View>
  );
}

export type TabSpec = { id: string; label: string; icon: LucideIcon };

export function TabBar({
  tabs,
  active,
  onSelect,
}: {
  tabs: TabSpec[];
  active: string;
  onSelect: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.tabbar, { paddingBottom: insets.bottom, height: size.tabbar + insets.bottom }]}
    >
      {tabs.map(({ id, label, icon: Icon }) => {
        const on = id === active;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              onSelect(id);
            }}
            style={({ pressed }) => [styles.tab, pressed && { backgroundColor: color.sunken }]}
          >
            <Icon
              size={24}
              strokeWidth={on ? 2.25 : 1.75}
              color={on ? color["primary-text"] : color["fg-muted"]}
            />
            <Text
              style={[
                type.caption,
                {
                  fontWeight: weight.semibold,
                  color: on ? color["primary-text"] : color["fg-muted"],
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Toast ----------
export type ToastTone = "success" | "info" | "danger";
type ToastState = { message: string; tone: ToastTone; id: number };

export function useToast(ms = 3500) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);
  const show = useCallback(
    (message: string, tone: ToastTone = "info") => {
      clearTimeout(timer.current);
      seq.current += 1;
      setToast({ message, tone, id: seq.current });
      timer.current = setTimeout(() => {
        setToast(null);
      }, ms);
    },
    [ms],
  );
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return { toast, show };
}

const toastIcon = { success: CircleCheck, info: Navigation, danger: CircleAlert };

function ToastBubble({ toast }: { toast: ToastState }) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: duration.fade,
      easing: easeOut,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [v, toast.id]);
  const Icon = toastIcon[toast.tone];
  return (
    <Animated.View
      style={[
        styles.toast,
        {
          opacity: v,
          transform: [
            {
              translateY: reduced ? 0 : v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }),
            },
          ],
        },
      ]}
    >
      <Icon size={20} strokeWidth={1.75} color={color.surface} />
      <Text style={[type.body, { fontWeight: weight.semibold, color: color.surface }]}>
        {toast.message}
      </Text>
    </Animated.View>
  );
}

export function Toast({ toast }: { toast: ToastState | null }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessible
      role="status"
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={[styles.toastWrap, { top: insets.top + size.topbar + size.nudge }]}
    >
      {toast ? <ToastBubble key={toast.id} toast={toast} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stretch: { alignSelf: "stretch" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    borderRadius: radius.md,
  },
  buttonMd: { minHeight: size.tap, paddingHorizontal: 20 },
  buttonLg: { minHeight: 56, paddingHorizontal: space.xl },
  iconButton: {
    width: size.tap,
    height: size.tap,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  field: { gap: space.xs },
  fieldLabel: { fontWeight: weight.semibold, color: color.fg },
  input: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
  },
  inputText: { flex: 1, height: 48, ...type.body, color: color.fg },
  chip: {
    minHeight: size.tap,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
  },
  chipRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: color["primary-soft"],
  },
  avatarMd: { width: 44, height: 44 },
  avatarLg: { width: 56, height: 56 },
  avatarText: { color: color["primary-text"] },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: space.xs,
  },
  card: {
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    padding: space.lg,
    ...shadow.float,
  },
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  rowBody: { flex: 1, minWidth: 0 },
  strip: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    backgroundColor: color.canvas,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    gap: 2,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
  },
  statDivider: { borderLeftWidth: 1, borderLeftColor: color.border },
  empty: {
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xxl,
    paddingVertical: 48,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    marginBottom: space.xs,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: color["primary-soft"],
  },
  centered: { textAlign: "center" },
  topbarWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: space.md,
  },
  topbar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    paddingHorizontal: space.xs,
    ...shadow.float,
  },
  topbarTitle: {
    flex: 1,
    paddingHorizontal: space.md,
    fontWeight: weight.semibold,
    color: color.fg,
  },
  tabbar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: color.border,
    backgroundColor: color.surface,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  toastWrap: {
    position: "absolute",
    left: space.md,
    right: space.md,
    zIndex: 20,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radius.md,
    backgroundColor: color.fg,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    ...shadow.float,
  },
});
