import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Space, usePalette } from '@/constants/theme';
import { refreshAll, repo, useProfile } from '@/data';
import { bookingAt, holdsSlot, openHours, priceAt } from '@/domain/engine';
import { addDays, formatHour, formatRange, nextDays, slotStartMs, today } from '@/domain/time';
import type { Booking } from '@/domain/types';
import { DayStrip, useNow } from '@/features/shared';
import { money, useDates, useT } from '@/i18n';
import { Button, Card, Chip, ChipRow, Empty, Icon, Loading, Screen, Section, Tag, Txt } from '@/ui/kit';

export default function Schedule() {
  const t = useT();
  const c = usePalette();
  const d = useDates();
  const now = useNow();
  const { data: profile } = useProfile();
  const { data: venues, isLoading } = useQuery({
    queryKey: ['my-venues', profile?.id],
    queryFn: () => repo.listMyVenues(),
    enabled: !!profile,
  });

  const dates = useMemo(() => nextDays(addDays(today(), -1), 16), []);
  const [date, setDate] = useState(today());
  const [venueId, setVenueId] = useState<string | null>(null);
  const [pitchId, setPitchId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const venue = venues?.find((v) => v.id === venueId) ?? venues?.[0];
  const pitch = venue?.pitches.find((p) => p.id === pitchId) ?? venue?.pitches[0];

  // The day before is included because a late booking can run past midnight.
  const { data: bookings } = useQuery({
    queryKey: ['venue-bookings', venue?.id, date],
    queryFn: () => repo.listVenueBookings(venue!.id, addDays(date, -1), date),
    enabled: !!venue,
    refetchInterval: 30_000,
  });
  const { data: requests } = useQuery({
    queryKey: ['requests', profile?.id],
    queryFn: () => repo.listPendingRequests(),
    enabled: !!profile,
    refetchInterval: 30_000,
  });

  if (isLoading) return <Loading />;
  if (!venue) {
    return (
      <Screen topInset>
        <Empty
          icon="business-outline"
          title={t('no_venue_yet')}
          action={<Button title={t('go_to_venue')} onPress={() => router.navigate('/venue')} />}
        />
      </Screen>
    );
  }

  const respond = async (b: Booking, accept: boolean) => {
    setBusyId(b.id);
    try {
      await repo.respondToBooking(b.id, accept);
    } finally {
      await refreshAll();
      setBusyId(null);
    }
  };

  const pitchBookings = (bookings ?? []).filter((b) => b.pitchId === pitch?.id && holdsSlot(b));
  const rows = pitch ? dayRows(openHours(pitch, date), pitchBookings, date) : [];

  return (
    <Screen topInset>
      <Txt v="title" accessibilityRole="header">
        {venue.name}
      </Txt>

      {venues && venues.length > 1 ? (
        <ChipRow>
          {venues.map((v) => (
            <Chip key={v.id} label={v.name} selected={v.id === venue.id} onPress={() => { setVenueId(v.id); setPitchId(null); }} />
          ))}
        </ChipRow>
      ) : null}

      {requests?.length ? (
        <Section title={`${t('requests')} · ${requests.length}`}>
          {requests
            .sort((a, b) => slotStartMs(a.date, a.startHour) - slotStartMs(b.date, b.startHour))
            .map((b) => (
              <Card key={b.id}>
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}>
                  <Txt v="strong">
                    {d.relative(b.date)} · {formatRange(b.startHour, b.hours)}
                  </Txt>
                  <Txt tone="muted">
                    {b.pitchName} · {b.customerName} · {money(b.priceAmd)}
                  </Txt>
                  {b.note ? <Txt v="small" tone="muted">“{b.note}”</Txt> : null}
                </Pressable>
                <View style={{ flexDirection: 'row', gap: Space.sm }}>
                  <Button kind="danger" title={t('decline')} loading={busyId === b.id} onPress={() => respond(b, false)} style={{ flex: 1 }} />
                  <Button testID={`accept-${b.id}`} title={t('confirm')} loading={busyId === b.id} onPress={() => respond(b, true)} style={{ flex: 1 }} />
                </View>
              </Card>
            ))}
        </Section>
      ) : null}

      <DayStrip dates={dates} value={date} onChange={(v) => v && setDate(v)} />

      {venue.pitches.length > 1 ? (
        <ChipRow>
          {venue.pitches.map((p) => (
            <Chip key={p.id} label={p.name} selected={p.id === pitch?.id} onPress={() => setPitchId(p.id)} />
          ))}
        </ChipRow>
      ) : null}

      {!pitch ? (
        <Empty icon="add-circle-outline" title={t('no_pitches')} action={<Button title={t('go_to_venue')} onPress={() => router.navigate('/venue')} />} />
      ) : rows.length === 0 ? (
        <Empty icon="moon-outline" title={t('closed_day')} />
      ) : (
        <View style={[styles.agenda, { backgroundColor: c.surface, borderColor: c.line }]}>
          {rows.map((row, i) => {
            const past = slotStartMs(date, row.hour) <= now;
            const border = i ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : null;
            if (row.booking) {
              const b = row.booking;
              const tone = b.source === 'block' ? 'muted' : b.status === 'pending' ? 'warn' : 'good';
              return (
                <Pressable
                  key={row.hour}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
                  style={[styles.row, border, { minHeight: 56 * row.span }]}>
                  <Txt v="strong" style={styles.time}>
                    {formatHour(row.hour)}
                  </Txt>
                  <View style={[styles.entry, { backgroundColor: tone === 'good' ? c.primarySoft : tone === 'warn' ? c.warnSoft : c.sunken }]}>
                    <View style={{ flex: 1 }}>
                      <Txt v="strong" numberOfLines={1}>
                        {b.source === 'block' ? b.note || t('source_block') : b.customerName || t('source_manual')}
                      </Txt>
                      <Txt v="small" tone="muted" numberOfLines={1}>
                        {formatRange(b.startHour, b.hours)}
                        {b.source !== 'block' ? ` · ${money(b.priceAmd)}` : ''}
                      </Txt>
                    </View>
                    {b.status === 'pending' ? <Tag label={t('status_pending')} tone="warn" /> : null}
                    {b.seriesId ? <Icon name="repeat" size={16} tone="muted" /> : null}
                    {b.source === 'app' ? <Tag label={t('source_app')} tone="info" /> : null}
                  </View>
                </Pressable>
              );
            }
            return (
              <Pressable
                key={row.hour}
                testID={`free-${row.hour}`}
                accessibilityRole="button"
                accessibilityLabel={`${formatHour(row.hour)}, ${t('free')}, ${t('add_entry')}`}
                disabled={past}
                onPress={() =>
                  router.push({ pathname: '/owner/manual', params: { venueId: venue.id, pitchId: pitch.id, date, hour: String(row.hour) } })
                }
                style={[styles.row, border, past && { opacity: 0.4 }]}>
                <Txt v="strong" style={styles.time}>
                  {formatHour(row.hour)}
                </Txt>
                <Txt tone="muted" style={{ flex: 1 }}>
                  {t('free')} · {money(priceAt(pitch, date, row.hour))}
                </Txt>
                {past ? null : <Icon name="add-circle-outline" tone="primary" size={24} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

interface Row {
  hour: number;
  booking: Booking | null;
  span: number;
}

/** One row per free hour and one (taller) row per booking, including blocks outside opening hours. */
function dayRows(open: number[], bookings: Booking[], date: string): Row[] {
  const hours = new Set(open);
  for (const b of bookings) {
    if (b.date === date) for (let i = 0; i < b.hours; i++) hours.add(b.startHour + i);
  }
  const rows: Row[] = [];
  let last: Row | null = null;
  for (const hour of [...hours].sort((a, b) => a - b)) {
    const booking = bookingAt(bookings, date, hour) ?? null;
    if (booking && last && last.booking?.id === booking.id) {
      last.span++;
      continue;
    }
    last = { hour, booking, span: 1 };
    rows.push(last);
  }
  return rows;
}

const styles = StyleSheet.create({
  agenda: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.md, paddingVertical: Space.sm, minHeight: 56 },
  time: { width: 52 },
  entry: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: Space.sm, borderRadius: Radius.sm, paddingHorizontal: Space.md, paddingVertical: Space.sm },
});
