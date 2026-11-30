import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Display, MaxWidth, Radius, Space, Touch, usePalette, type Palette } from '@/constants/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const nativeDriver = Platform.OS !== 'web';
const upper: TextStyle = { textTransform: 'uppercase' };

/**
 * Type scale. Display styles use the condensed face in capitals; running text
 * stays in the system font so long Armenian and Russian strings remain easy to read.
 */
const sizes = {
  display: { fontFamily: Display.black, fontSize: 46, lineHeight: 46, letterSpacing: 0.2, ...upper },
  title: { fontFamily: Display.black, fontSize: 34, lineHeight: 36, letterSpacing: 0.2, ...upper },
  heading: { fontFamily: Display.bold, fontSize: 22, lineHeight: 26, letterSpacing: 0.4, ...upper },
  numeral: { fontFamily: Display.black, fontSize: 26, lineHeight: 28, letterSpacing: 0.3 },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  strong: { fontSize: 16, lineHeight: 23, fontWeight: '700' },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.9, ...upper },
} as const;

type Tone = keyof Pick<Palette, 'ink' | 'muted' | 'primary' | 'primaryInk' | 'good' | 'danger' | 'warn' | 'info' | 'bg'>;

export function Txt({
  v = 'body',
  tone = 'ink',
  style,
  ...rest
}: TextProps & { v?: keyof typeof sizes; tone?: Tone }) {
  const c = usePalette();
  return <Text {...rest} style={[{ color: c[tone] }, sizes[v], style]} />;
}

export function Icon({ name, size = 20, tone = 'ink' }: { name: IconName; size?: number; tone?: Tone }) {
  const c = usePalette();
  return <Ionicons name={name} size={size} color={c[tone]} />;
}

/** Pressable that dips slightly under the finger. */
export function PressableScale({
  style,
  children,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: nativeDriver, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable disabled={disabled} onPressIn={() => to(0.97)} onPressOut={() => to(1)} {...rest}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Content rises into place once, on mount. `index` staggers a list. */
export function Rise({ children, index = 0 }: { children: ReactNode; index?: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 320,
      delay: Math.min(index, 8) * 45,
      useNativeDriver: nativeDriver,
    }).start();
  }, [v, index]);
  return (
    <Animated.View
      style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Page container: scrolls, keeps content at a readable width, respects safe areas. */
export function Screen({
  children,
  footer,
  scroll = true,
  topInset = false,
  pad = true,
}: {
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  topInset?: boolean;
  pad?: boolean;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const inner: StyleProp<ViewStyle> = [
    styles.inner,
    pad && { padding: Space.lg },
    { paddingTop: (pad ? Space.lg : 0) + (topInset ? insets.top : 0) },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: Space.xxl }}>
          <View style={inner}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[inner, { flex: 1 }]}>{children}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: c.bg, borderTopColor: c.line, paddingBottom: Space.md + insets.bottom },
          ]}>
          <View style={styles.footerInner}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

/** Screen opener: small eyebrow, large slanted title. */
export function Hero({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return (
    <View style={{ gap: Space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 20 }}>
        <Stripes />
        {eyebrow ? (
          <Txt v="label" tone="muted" style={{ flex: 1 }} numberOfLines={1}>
            {eyebrow}
          </Txt>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {right}
      </View>
      <Txt v="display" accessibilityRole="header" style={styles.slant}>
        {title}
      </Txt>
    </View>
  );
}

/** Three speed lines — the brand's small signature. */
export function Stripes() {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} aria-hidden>
      {[1, 0.6, 0.3].map((o) => (
        <View key={o} style={{ width: 5, height: 14, backgroundColor: c.primary, opacity: o, transform: [{ skewX: '-18deg' }] }} />
      ))}
    </View>
  );
}

export function Card({ children, style, onPress, label }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  label?: string;
}) {
  const c = usePalette();
  const base = [styles.card, { backgroundColor: c.surface }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={base}>
      {children}
    </PressableScale>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
  testID,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const c = usePalette();
  const off = disabled || loading;
  const bg = { primary: c.primary, secondary: 'transparent', ghost: 'transparent', danger: c.dangerSoft }[kind];
  const tone: Tone = ({ primary: 'primaryInk', secondary: 'ink', ghost: 'ink', danger: 'danger' } as const)[kind];
  // Layout props (flex, width) belong on the pressable; the look belongs on the animated face.
  return (
    <View style={style}>
      <PressableScale
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!off, busy: !!loading }}
        disabled={off}
        onPress={onPress}
        style={[
          styles.button,
          { backgroundColor: bg, opacity: off ? 0.4 : 1 },
          kind === 'secondary' && { borderWidth: 1.5, borderColor: c.ink },
        ]}>
        {loading ? (
          <ActivityIndicator color={c[tone]} />
        ) : (
          <>
            {icon ? <Icon name={icon} size={18} tone={tone} /> : null}
            <Text
              numberOfLines={1}
              style={[styles.buttonLabel, { color: c[tone] }, kind === 'ghost' && { textDecorationLine: 'underline' }]}>
              {title}
            </Text>
          </>
        )}
      </PressableScale>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  testID,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  testID?: string;
}) {
  const c = usePalette();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={4}
      style={[
        styles.chip,
        { backgroundColor: selected ? c.ink : 'transparent', borderColor: selected ? c.ink : c.line },
      ]}>
      {icon ? <Ionicons name={icon} size={15} color={selected ? c.bg : c.muted} /> : null}
      <Text style={[sizes.label, { color: selected ? c.bg : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Horizontally scrolling row that bleeds to the screen edge. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -Space.lg, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: Space.lg, gap: Space.sm }}>
      {children}
    </ScrollView>
  );
}

export function Tag({ label, tone = 'muted', icon }: {
  label: string;
  tone?: 'muted' | 'good' | 'warn' | 'bad' | 'info' | 'solid';
  icon?: IconName;
}) {
  const c = usePalette();
  const map = {
    muted: [c.sunken, c.muted],
    good: [c.goodSoft, c.good],
    warn: [c.warnSoft, c.warn],
    bad: [c.dangerSoft, c.danger],
    info: [c.infoSoft, c.info],
    solid: [c.primary, c.primaryInk],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text style={[sizes.label, { color: fg, fontSize: 11 }]}>{label}</Text>
    </View>
  );
}

export function Field({
  label,
  hint,
  error,
  prefix,
  icon,
  hideLabel,
  ...input
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
  prefix?: string;
  icon?: IconName;
  /** The label stays available to screen readers. Only for fields whose purpose is obvious, like search. */
  hideLabel?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {hideLabel ? null : (
        <Txt v="label" tone="muted">
          {label}
        </Txt>
      )}
      <View
        style={[
          styles.input,
          { backgroundColor: c.surface, borderColor: error ? c.danger : 'transparent' },
          input.multiline && { minHeight: 96, alignItems: 'flex-start' },
        ]}>
        {icon ? <Icon name={icon} size={18} tone="muted" /> : null}
        {prefix ? <Txt v="strong">{prefix}</Txt> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          {...input}
          style={[sizes.body, styles.inputText, { color: c.ink }]}
        />
      </View>
      {error ? (
        <Txt v="small" tone="danger" accessibilityRole="alert">
          {error}
        </Txt>
      ) : hint ? (
        <Txt v="small" tone="muted">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  format = String,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  format?: (v: number) => string;
  label: string;
}) {
  const c = usePalette();
  const btn = (delta: number, icon: IconName) => {
    const next = value + delta;
    const off = next < min || next > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${delta > 0 ? '+' : '−'}`}
        disabled={off}
        onPress={() => onChange(next)}
        style={[styles.stepBtn, { borderColor: c.ink, opacity: off ? 0.25 : 1 }]}>
        <Icon name={icon} size={18} />
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper} accessibilityLabel={`${label}: ${format(value)}`}>
      {btn(-1, 'remove')}
      <Txt v="numeral" style={{ minWidth: 62, textAlign: 'center', fontSize: 22 }}>
        {format(value)}
      </Txt>
      {btn(1, 'add')}
    </View>
  );
}

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const c = usePalette();
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="strong">{label}</Txt>
        {hint ? (
          <Txt v="small" tone="muted">
            {hint}
          </Txt>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: c.good, false: c.line }}
        thumbColor="#FFFFFF"
        {...({ activeThumbColor: '#FFFFFF' } as object)}
      />
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = usePalette();
  return (
    <View style={[styles.segmented, { borderBottomColor: c.line }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, { borderBottomColor: on ? c.ink : 'transparent' }]}>
            <Txt v="heading" tone={on ? 'ink' : 'muted'} numberOfLines={1} style={{ fontSize: 18 }}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Notice({
  text,
  tone = 'info',
  icon = 'information-circle-outline',
}: {
  text: string;
  tone?: 'info' | 'warn' | 'bad' | 'good';
  icon?: IconName;
}) {
  const c = usePalette();
  const map = {
    info: [c.surface, 'ink'],
    warn: [c.warnSoft, 'warn'],
    bad: [c.dangerSoft, 'danger'],
    good: [c.goodSoft, 'good'],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.notice, { backgroundColor: bg }]} accessibilityRole={tone === 'bad' ? 'alert' : undefined}>
      <Icon name={icon} tone={fg} />
      <Txt v="small" tone={fg} style={{ flex: 1, fontWeight: '600' }}>
        {text}
      </Txt>
    </View>
  );
}

export function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  const c = usePalette();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.surface }]}>
        <Icon name={icon} size={30} tone="ink" />
      </View>
      <Txt v="title" style={{ textAlign: 'center', fontSize: 28, lineHeight: 30 }}>
        {title}
      </Txt>
      {text ? (
        <Txt tone="muted" style={{ textAlign: 'center' }}>
          {text}
        </Txt>
      ) : null}
      {action}
    </View>
  );
}

export function Loading() {
  const c = usePalette();
  return (
    <View style={{ padding: Space.xxl, alignItems: 'center' }}>
      <ActivityIndicator color={c.ink} />
    </View>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ gap: Space.md }}>
      <View style={styles.sectionHead}>
        <Txt v="heading" accessibilityRole="header">
          {title}
        </Txt>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Line({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.line}>
      <View style={{ paddingTop: 2 }}>
        <Icon name={icon} size={18} tone="muted" />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export const gap = (n: keyof typeof Space): ViewStyle => ({ gap: Space[n] });

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xl },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: Space.md, paddingHorizontal: Space.lg },
  footerInner: { width: '100%', maxWidth: MaxWidth - Space.lg * 2, alignSelf: 'center', gap: Space.sm },
  slant: { transform: [{ skewX: '-7deg' }], transformOrigin: 'left' } as ViewStyle,
  card: { borderRadius: Radius.lg, padding: Space.lg, gap: Space.md },
  button: {
    minHeight: 56,
    borderRadius: Radius.pill,
    paddingHorizontal: Space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
  },
  buttonLabel: { fontFamily: Display.bold, fontSize: 18, lineHeight: 22, letterSpacing: 0.9, textTransform: 'uppercase' },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  input: {
    minHeight: 56,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  inputText: { flex: 1, paddingVertical: Space.md, outlineStyle: 'none' } as never,
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  stepBtn: {
    width: Touch,
    height: Touch,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: Touch },
  segmented: { flexDirection: 'row', gap: Space.xl, borderBottomWidth: 1 },
  segment: { minHeight: Touch, justifyContent: 'center', borderBottomWidth: 3, marginBottom: -1 },
  notice: { flexDirection: 'row', gap: Space.sm, padding: Space.lg, borderRadius: Radius.md, alignItems: 'flex-start' },
  empty: { alignItems: 'center', gap: Space.md, paddingVertical: Space.xxl, paddingHorizontal: Space.lg },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.md },
  line: { flexDirection: 'row', gap: Space.sm, alignItems: 'flex-start' },
});
