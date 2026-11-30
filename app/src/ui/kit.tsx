import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Font, MaxWidth, Radius, Space, Touch, usePalette, type Palette } from '@/constants/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const sizes = {
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 19, lineHeight: 25, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
} as const;

type Tone = keyof Pick<Palette, 'ink' | 'muted' | 'primary' | 'danger' | 'warn' | 'primaryInk' | 'accentInk' | 'info'>;

export function Txt({
  v = 'body',
  tone = 'ink',
  style,
  ...rest
}: TextProps & { v?: keyof typeof sizes; tone?: Tone }) {
  const c = usePalette();
  return <Text {...rest} style={[{ color: c[tone], fontFamily: Font }, sizes[v], style]} />;
}

export function Icon({ name, size = 20, tone = 'ink' }: { name: IconName; size?: number; tone?: Tone }) {
  const c = usePalette();
  return <Ionicons name={name} size={size} color={c[tone]} />;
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
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: Space.xxl }}>
          <View style={inner}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[inner, { flex: 1 }]}>{children}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: Space.md + insets.bottom },
          ]}>
          <View style={styles.footerInner}>{footer}</View>
        </View>
      ) : null}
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
  const base = [styles.card, { backgroundColor: c.surface, borderColor: c.line }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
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
  const bg = { primary: c.primary, secondary: c.sunken, ghost: 'transparent', danger: c.dangerSoft }[kind];
  const tone: Tone = ({ primary: 'primaryInk', secondary: 'ink', ghost: 'primary', danger: 'danger' } as const)[kind];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: off ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={c[tone]} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={18} tone={tone} /> : null}
          <Txt v="strong" tone={tone} numberOfLines={1}>
            {title}
          </Txt>
        </>
      )}
    </Pressable>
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
        {
          backgroundColor: selected ? c.ink : c.surface,
          borderColor: selected ? c.ink : c.line,
        },
      ]}>
      {icon ? <Ionicons name={icon} size={15} color={selected ? c.bg : c.muted} /> : null}
      <Text style={[sizes.label, { color: selected ? c.bg : c.ink, fontFamily: Font }]}>{label}</Text>
    </Pressable>
  );
}

/** Horizontally scrolling row of chips that bleeds to the screen edge. */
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

export function Tag({ label, tone = 'muted' }: { label: string; tone?: 'muted' | 'good' | 'warn' | 'bad' | 'info' }) {
  const c = usePalette();
  const map = {
    muted: [c.sunken, c.muted],
    good: [c.primarySoft, c.primary],
    warn: [c.warnSoft, c.warn],
    bad: [c.dangerSoft, c.danger],
    info: [c.infoSoft, c.info],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <Text style={[sizes.label, { color: fg, fontFamily: Font }]}>{label}</Text>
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
    <View style={{ gap: Space.xs }}>
      {hideLabel ? null : (
        <Txt v="label" tone="muted">
          {label}
        </Txt>
      )}
      <View
        style={[
          styles.input,
          { backgroundColor: c.surface, borderColor: error ? c.danger : c.line },
          input.multiline && { minHeight: 88, alignItems: 'flex-start' },
        ]}>
        {icon ? <Icon name={icon} size={18} tone="muted" /> : null}
        {prefix ? <Txt tone="muted">{prefix}</Txt> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          {...input}
          style={[sizes.body, styles.inputText, { color: c.ink, fontFamily: Font }]}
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
        style={[styles.stepBtn, { backgroundColor: c.sunken, opacity: off ? 0.35 : 1 }]}>
        <Icon name={icon} size={18} />
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper} accessibilityLabel={`${label}: ${format(value)}`}>
      {btn(-1, 'remove')}
      <Txt v="strong" style={{ minWidth: 56, textAlign: 'center' }}>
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
        trackColor={{ true: c.primary, false: c.line }}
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
    <View style={[styles.segmented, { backgroundColor: c.sunken }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && { backgroundColor: c.surface }]}>
            <Txt v="label" tone={on ? 'ink' : 'muted'} numberOfLines={1}>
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
    info: [c.infoSoft, 'info'],
    warn: [c.warnSoft, 'warn'],
    bad: [c.dangerSoft, 'danger'],
    good: [c.primarySoft, 'primary'],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View
      style={[styles.notice, { backgroundColor: bg }]}
      accessibilityRole={tone === 'bad' ? 'alert' : undefined}>
      <Icon name={icon} tone={fg} />
      <Txt v="small" tone={fg} style={{ flex: 1 }}>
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
      <View style={[styles.emptyIcon, { backgroundColor: c.sunken }]}>
        <Icon name={icon} size={28} tone="muted" />
      </View>
      <Txt v="heading" style={{ textAlign: 'center' }}>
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
      <ActivityIndicator color={c.primary} />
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
      <Icon name={icon} size={18} tone="muted" />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export const gap = (n: keyof typeof Space): ViewStyle => ({ gap: Space[n] });

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.lg },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: Space.md, paddingHorizontal: Space.lg },
  footerInner: { width: '100%', maxWidth: MaxWidth - Space.lg * 2, alignSelf: 'center', gap: Space.sm },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Space.lg, gap: Space.md },
  button: {
    minHeight: 50,
    borderRadius: Radius.md,
    paddingHorizontal: Space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.sm, alignSelf: 'flex-start' },
  input: {
    minHeight: 50,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  inputText: { flex: 1, paddingVertical: Space.md, outlineStyle: 'none' } as never,
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  stepBtn: {
    width: Touch,
    height: Touch,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: Touch },
  segmented: { flexDirection: 'row', borderRadius: Radius.md, padding: 3 },
  segment: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.sm,
  },
  notice: { flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: Radius.md, alignItems: 'flex-start' },
  empty: { alignItems: 'center', gap: Space.md, paddingVertical: Space.xxl, paddingHorizontal: Space.lg },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.md },
  line: { flexDirection: 'row', gap: Space.sm, alignItems: 'flex-start' },
});
