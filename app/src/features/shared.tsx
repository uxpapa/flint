import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { Space } from '@/constants/theme';
import { formatRange } from '@/domain/time';
import type { Booking, BookingStatus, Pitch, Venue } from '@/domain/types';
import { money, useDates, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { Card, Chip, ChipRow, Icon, Tag, Txt } from '@/ui/kit';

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

/** Day picker. With `anyLabel` the first chip clears the selection. */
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
  return (
    <ChipRow>
      {anyLabel ? <Chip label={anyLabel} selected={value === null} onPress={() => onChange(null)} /> : null}
      {dates.map((date) => (
        <Chip
          key={date}
          testID={`day-${date}`}
          label={d.relative(date)}
          selected={value === date}
          onPress={() => onChange(date)}
        />
      ))}
    </ChipRow>
  );
}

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
  const when = `${d.relative(booking.date)} · ${formatRange(booking.startHour, booking.hours)}`;
  return (
    <Card onPress={onPress} label={`${booking.venueName}, ${when}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Space.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="strong">{when}</Txt>
          <Txt tone="muted">
            {showCustomer
              ? `${booking.pitchName} · ${booking.customerName || t(`source_${booking.source}` as Key)}`
              : `${booking.venueName} · ${booking.pitchName}`}
          </Txt>
        </View>
        <Icon name="chevron-forward" tone="muted" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, flexWrap: 'wrap' }}>
        <StatusTag status={booking.status} />
        {booking.seriesId ? <Tag label={t('weekly_series')} tone="info" /> : null}
        {booking.source !== 'block' ? (
          <Txt v="small" tone="muted">
            {money(booking.priceAmd)}
          </Txt>
        ) : null}
      </View>
    </Card>
  );
}
