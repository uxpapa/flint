import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Space, usePalette } from '@/constants/theme';
import { dayOfMonth, formatRange, monthIndex, today } from '@/domain/time';
import type { Booking, BookingStatus, Pitch, Venue } from '@/domain/types';
import { money, useDates, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { ChipRow, Icon, PressableScale, Tag, Txt } from '@/ui/kit';

/** Current time as state, refreshed every minute, so render stays pure. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function usePitchLabel() {
  const t = useT();
  return (p: Pitch) => `${p.format} · ${t(`cover_${p.cover}` as Key)} · ${t(`surface_${p.surface}` as Key)}`;
}

export function openMaps(v: Pick<Venue, 'lat' | 'lng' | 'address' | 'name'>) {
  const q = v.lat != null && v.lng != null ? `${v.lat},${v.lng}` : `${v.name}, ${v.address}, Yerevan`;
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`).catch(() => {});
}

export function callPhone(phone: string) {
  Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {});
}

const STATUS_TONE: Record<BookingStatus, 'good' | 'warn' | 'bad' | 'muted'> = {
  confirmed: 'good',
  pending: 'warn',
  declined: 'bad',
  cancelled: 'muted',
  no_show: 'bad',
};

export function StatusTag({ status }: { status: BookingStatus }) {
  const t = useT();
  return <Tag label={t(`status_${status}` as Key)} tone={STATUS_TONE[status]} />;
}

/** Day picker as date tiles. With `anyLabel` the first tile clears the selection. */
export function DayStrip({
  dates,
  value,
  onChange,
  anyLabel,
}: {
  dates: string[];
  value: string | null;
  onChange: (d: string | null) => void;
  anyLabel?: string;
}) {
  const d = useDates();
  const t = useT();
  const c = usePalette();
  const now = today();
  const months = t('months_short').split(',');

  const tile = (key: string, on: boolean, press: () => void, label: string, top: string, mid: string, bottom: string, testID?: string) => (
    <Pressable
      key={key}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={press}
      style={[styles.day, { backgroundColor: on ? c.primary : c.surface }]}>
      <Txt v="label" tone={on ? 'primaryInk' : 'muted'} style={{ fontSize: 11 }} numberOfLines={1}>
        {top}
      </Txt>
      <Txt v="numeral" tone={on ? 'primaryInk' : 'ink'} style={{ fontSize: 30, lineHeight: 32 }}>
        {mid}
      </Txt>
      <Txt v="label" tone={on ? 'primaryInk' : 'muted'} style={{ fontSize: 11 }} numberOfLines={1}>
        {bottom}
      </Txt>
    </Pressable>
  );

  return (
    <ChipRow>
      {anyLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: value === null }}
          onPress={() => onChange(null)}
          style={[styles.day, styles.anyDay, { backgroundColor: value === null ? c.primary : c.surface }]}>
          <Icon name="calendar" size={24} tone={value === null ? 'primaryInk' : 'ink'} />
          <Txt v="label" tone={value === null ? 'primaryInk' : 'muted'} style={{ fontSize: 11, textAlign: 'center' }} numberOfLines={2}>
            {anyLabel}
          </Txt>
        </Pressable>
      ) : null}
      {dates.map((date) =>
        tile(
          date,
          value === date,
          () => onChange(date),
          d.relative(date),
          date === now ? t('today') : d.dayName(date),
          String(dayOfMonth(date)),
          months[monthIndex(date)],
          `day-${date}`,
        ),
      )}
    </ChipRow>
  );
}

/** Booking as a ticket stub: date block on the left, details on the right. */
export function BookingCard({
  booking,
  onPress,
  showCustomer,
}: {
  booking: Booking;
  onPress: () => void;
  showCustomer?: boolean;
}) {
  const t = useT();
  const d = useDates();
  const c = usePalette();
  const months = t('months_short').split(',');
  const live = booking.status === 'pending' || booking.status === 'confirmed';
  const when = `${d.relative(booking.date)} · ${formatRange(booking.startHour, booking.hours)}`;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${booking.venueName}, ${when}`}
      onPress={onPress}
      style={[styles.ticket, { backgroundColor: c.surface, opacity: live ? 1 : 0.6 }]}>
      <View style={[styles.stub, { backgroundColor: live ? c.primary : c.sunken }]}>
        <Txt v="label" tone={live ? 'primaryInk' : 'muted'} style={{ fontSize: 11 }}>
          {d.dayName(booking.date)}
        </Txt>
        <Txt v="numeral" tone={live ? 'primaryInk' : 'muted'} style={{ fontSize: 34, lineHeight: 36 }}>
          {dayOfMonth(booking.date)}
        </Txt>
        <Txt v="label" tone={live ? 'primaryInk' : 'muted'} style={{ fontSize: 11 }}>
          {months[monthIndex(booking.date)]}
        </Txt>
      </View>
      <View style={{ flex: 1, padding: Space.lg, gap: Space.sm }}>
        <Txt v="numeral">{formatRange(booking.startHour, booking.hours)}</Txt>
        <Txt tone="muted" numberOfLines={1}>
          {showCustomer
            ? `${booking.pitchName} · ${booking.customerName || t(`source_${booking.source}` as Key)}`
            : `${booking.venueName} · ${booking.pitchName}`}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, flexWrap: 'wrap' }}>
          <StatusTag status={booking.status} />
          {booking.seriesId ? <Tag label={t('weekly_series')} tone="info" icon="repeat" /> : null}
          {booking.source !== 'block' ? (
            <Txt v="small" tone="muted" style={{ fontWeight: '700' }}>
              {money(booking.priceAmd)}
            </Txt>
          ) : null}
        </View>
      </View>
      <View style={{ justifyContent: 'center', paddingRight: Space.md }}>
        <Icon name="chevron-forward" tone="muted" />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  anyDay: { width: 92, gap: 6, paddingHorizontal: 6 },
  day: { width: 64, height: 86, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 1 },
  ticket: { flexDirection: 'row', borderRadius: Radius.lg, overflow: 'hidden' },
  stub: { width: 78, alignItems: 'center', justifyContent: 'center', gap: 1 },
});
