import { useEffect, useRef, type ReactNode } from "react";
import { ActivityIndicator, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle, KeyboardAvoidingView } from "react-native";
import { formatRupiah, rp } from "@pos/core";
import { c, r } from "./theme";
import { FadeIn, Tap } from "./motion";
import { useLayout } from "./layout";

export const money = (n: number) => formatRupiah(rp(n));

type BtnKind = "primary" | "secondary" | "danger" | "ghost";
export function Btn({ title, onPress, kind = "primary", disabled, big, style, loading, testID }: {
  title: string; onPress?: () => void; kind?: BtnKind; disabled?: boolean; big?: boolean; style?: ViewStyle; loading?: boolean; testID?: string;
}) {
  const bg = { primary: c.accent, secondary: c.surface, danger: c.surface, ghost: "transparent" }[kind];
  const fg = { primary: c.accentInk, secondary: c.ink, danger: c.danger, ghost: c.ink2 }[kind];
  const border = kind === "secondary" ? c.line : kind === "danger" ? c.danger : "transparent";
  return (
    <Tap testID={testID} accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading} onPress={onPress} scaleTo={big ? 0.98 : 0.96}
      style={[s.btn, big && s.btnBig, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : 1 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, big && { fontSize: 18 }, { color: fg }]}>{title}</Text>}
    </Tap>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress}
      style={[s.chip, active && { backgroundColor: c.accent, borderColor: c.accent }]}>
      <Text style={[s.chipText, active && { color: c.accentInk }]}>{label}</Text>
    </Tap>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {!!(props.label) && <Text style={s.label}>{props.label}</Text>}
      <TextInput disableFullscreenUI placeholderTextColor="#98a29c" {...props} style={[s.input, props.style]} />
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) { return <Text style={s.label}>{children}</Text>; }
export function H({ children, size = 22 }: { children: ReactNode; size?: number }) { return <Text style={{ fontSize: size, fontWeight: "700", color: c.ink }}>{children}</Text>; }
export function Muted({ children, style }: { children: ReactNode; style?: object }) { return <Text style={[{ color: c.ink2, fontSize: 14 }, style]}>{children}</Text>; }

/** Title bar for a full page in the side menu (same height as the selling screen's top bar). */
export function PageTop({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderColor: c.line }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 19, fontWeight: "800", color: c.ink }}>{title}</Text>
        {subtitle ? <Text style={{ color: c.ink2, fontSize: 13, marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Centered modal card; `side` docks it to the right edge for longer flows. */
/**
 * Pop-up. Its content scrolls as one, unless `fixed`: for content with its own scrolling lists. On
 * Android a list inside another vertical scroll area can't be scrolled, so give those flexShrink instead.
 */
export function Sheet({ visible, onClose, title, children, footer, width = 560, side, fixed }: {
  visible: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: number; side?: boolean; fixed?: boolean;
}) {
  const { w, compact } = useLayout();
  const sheetW = Math.min(width, w - (compact ? 16 : 48));    // never wider than the screen
  const body = { padding: compact ? 14 : 20, gap: compact ? 14 : 18 };
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent hardwareAccelerated onRequestClose={onClose} supportedOrientations={["landscape", "portrait"]}>
      {/* The pop-up moves up when the on-screen keyboard opens, so the field being typed in stays visible. */}
      <KeyboardAvoidingView behavior="padding" style={[s.overlay, compact && { padding: 8 }, side && { alignItems: "flex-end", justifyContent: "flex-start", padding: 0 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <FadeIn from={side ? 0 : 10} scale={side ? 1 : 0.98} duration={140} style={[s.sheet, { width: sheetW }, compact && { maxHeight: "96%" }, side && { height: "100%", borderRadius: 0, maxHeight: "100%" }]}>
          <View style={s.sheetHead}>
            <H size={20}>{title}</H>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}
              style={({ pressed }) => [s.close, pressed && { backgroundColor: c.surface2 }]}><Text style={{ fontSize: 19, color: c.ink2 }}>✕</Text></Pressable>
          </View>
          {fixed ? <View style={[body, { flexShrink: 1 }]}>{children}</View>
            : <ScrollView contentContainerStyle={body} keyboardShouldPersistTaps="handled">{children}</ScrollView>}
          {!!(footer) && <View style={s.sheetFoot}>{footer}</View>}
        </FadeIn>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Stepper({ value, onChange, min = 0 }: { value: number; onChange: (n: number) => void; min?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Pressable accessibilityLabel="Decrease" onPress={() => onChange(Math.max(min, value - 1))} style={s.step}><Text style={s.stepText}>−</Text></Pressable>
      <Text style={{ fontSize: 19, fontWeight: "700", minWidth: 36, textAlign: "center", color: c.ink }}>{value}</Text>
      <Pressable accessibilityLabel="Increase" onPress={() => onChange(value + 1)} style={s.step}><Text style={s.stepText}>+</Text></Pressable>
    </View>
  );
}

/** On/off switch drawn by the app (not the system's), same look on every tablet. */
export function Toggle({ value, onValueChange, disabled, accessibilityLabel }: {
  value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string;
}) {
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => { Animated.timing(x, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: false }).start(); }, [value, x]);
  return (
    <Pressable onPress={() => onValueChange(!value)} disabled={disabled} hitSlop={8}
      accessibilityRole="switch" accessibilityState={{ checked: value, disabled }} accessibilityLabel={accessibilityLabel}
      style={{ opacity: disabled ? 0.45 : 1 }}>
      <Animated.View style={[s.toggle, { backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [c.line, c.accent] }) }]}>
        <Animated.View style={[s.toggleThumb, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
      </Animated.View>
    </Pressable>
  );
}

/** Yes/no question in the app's own pop-up (instead of the system dialog). */
export function Confirm({ title, body, confirmLabel, cancelLabel, danger, onConfirm, onCancel }: {
  title: string; body: string; confirmLabel: string; cancelLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Sheet visible onClose={onCancel} title={title} width={480}
      footer={<><Btn kind="secondary" title={cancelLabel} onPress={onCancel} /><Btn style={{ flex: 1 }} kind={danger ? "danger" : "primary"} title={confirmLabel} onPress={onConfirm} /></>}>
      <Text style={{ fontSize: 15, lineHeight: 22, color: c.ink }}>{body}</Text>
    </Sheet>
  );
}

/** Numeric keypad for PINs and cash amounts. */
/** Number pad. `fill`: stretch across the available width (phones). */
export function Keypad({ onKey, extra = "00", compact: small, fill }: { onKey: (k: string) => void; extra?: string; compact?: boolean; fill?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", extra, "0", "⌫"];
  const { short } = useLayout();                              // small tablets: keys a bit lower so pop-ups fit
  const compact = small || short;
  const w = compact ? 88 : 96, h = short ? 52 : compact ? 60 : 72, gap = short ? 8 : compact ? 10 : 12;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", width: fill ? "100%" : 3 * w + 2 * gap, gap }}>
      {keys.map((k) => (
        <Tap key={k} accessibilityRole="button" accessibilityLabel={k === "⌫" ? "Delete" : k} disabled={!k} onPress={() => onKey(k)} scaleTo={0.92}
          style={[s.key, fill ? { flexBasis: "30%", flexGrow: 1, height: h } : { width: w, height: h }, !k && { opacity: 0 }]}>
          <Text style={{ fontSize: compact ? 22 : 26, fontWeight: "600", color: c.ink }}>{k}</Text>
        </Tap>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: "center" },
  toggleThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.surface, elevation: 2, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  btn: { minHeight: 54, paddingHorizontal: 20, borderRadius: r.md, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  btnBig: { minHeight: 68 },
  btnText: { fontSize: 14, fontWeight: "700", letterSpacing: 0.1 },
  chip: { paddingHorizontal: 18, minHeight: 48, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: "center" },
  chipText: { fontSize: 14, fontWeight: "600", color: c.ink },
  label: { fontSize: 14, fontWeight: "600", color: c.ink2 },
  input: { height: 54, borderWidth: 1, borderColor: c.line, borderRadius: r.md, paddingHorizontal: 14, fontSize: 15, backgroundColor: c.surface, color: c.ink },
  overlay: { flex: 1, backgroundColor: "rgba(16,24,20,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  sheet: { backgroundColor: c.bg, borderRadius: r.lg, maxHeight: "92%", overflow: "hidden", elevation: 16, shadowColor: "#0b1a12", shadowOpacity: 0.2, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } },
  close: { width: 48, height: 48, borderRadius: r.md, alignItems: "center", justifyContent: "center", marginRight: -8 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  sheetFoot: { padding: 16, borderTopWidth: 1, borderColor: c.line, flexDirection: "row", gap: 12, backgroundColor: c.surface },
  step: { width: 56, height: 56, borderRadius: r.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: "center", justifyContent: "center" },
  stepText: { fontSize: 21, color: c.ink, fontWeight: "600" },
  key: { width: 96, height: 72, borderRadius: r.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" },
});
