import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Brand, Display, Space } from '@/constants/theme';
import { refreshAll, repo } from '@/data';
import { sharePerPlayer, totalPrice } from '@/domain/engine';
import { formatRange } from '@/domain/time';
import { usePitchLabel } from '@/features/shared';
import { errorKey, money, useDates, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { PitchCover } from '@/ui/art';
import { Button, Card, Chip, Empty, Field, Line, Loading, Notice, Screen, Section, Txt } from '@/ui/kit';

const WEEK_OPTIONS = [1, 4, 8, 12];

export default function Book() {
  const p = useLocalSearchParams<{ pitchId: string; venueId: string; date: string; hour: string; hours: string }>();
  const t = useT();
  const d = useDates();
  const pitchLabel = usePitchLabel();
  const startHour = Number(p.hour);
  const hours = Number(p.hours);

  const { data: venue, isLoading } = useQuery({ queryKey: ['venue', p.venueId], queryFn: () => repo.getVenue(p.venueId) });
  const [weeks, setWeeks] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);

  if (isLoading) return <Loading />;
  const pitch = venue?.pitches.find((x) => x.id === p.pitchId);
  if (!venue || !pitch) return <Empty icon="alert-circle-outline" title={t('err_not_found')} />;

  const total = totalPrice(pitch, p.date, startHour, hours);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await repo.createBooking({ pitchId: pitch.id, date: p.date, startHour, hours, weeks, note: note.trim() });
      await refreshAll();
      router.dismissTo('/bookings');
      router.push({
        pathname: '/booking/[id]',
        params: { id: res.created[0].id, made: String(res.created.length), skipped: res.skippedDates.join(',') },
      });
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <>
          {error ? <Notice text={t(error)} tone="bad" icon="alert-circle-outline" /> : null}
          <Button
            testID="confirm"
            title={t(venue.autoConfirm ? 'confirm_book' : 'confirm_request')}
            onPress={submit}
            loading={busy}
          />
        </>
      }>
      <PitchCover seed={venue.id} height={190}>
        <View style={ticket.body}>
          <Text style={ticket.eyebrow}>{d.relative(p.date)}</Text>
          <Text style={ticket.time}>{formatRange(startHour, hours)}</Text>
          <Text style={ticket.venue} numberOfLines={1}>
            {venue.name} · {pitch.name}
          </Text>
        </View>
      </PitchCover>
      <Card>
        <Line icon="football-outline">
          <Txt>{pitchLabel(pitch)}</Txt>
        </Line>
        <Line icon="location-outline">
          <Txt>{venue.address}</Txt>
        </Line>
        <Line icon={venue.autoConfirm ? 'flash-outline' : 'time-outline'}>
          <Txt>{t(venue.autoConfirm ? 'instant' : 'by_request')}</Txt>
        </Line>
      </Card>

      <Section title={t('repeat')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {WEEK_OPTIONS.map((n) => (
            <Chip
              key={n}
              testID={`weeks-${n}`}
              label={n === 1 ? t('once') : t('weeks_n', { n })}
              selected={weeks === n}
              onPress={() => setWeeks(n)}
            />
          ))}
        </View>
        {weeks > 1 ? (
          <Txt v="small" tone="muted">
            {t('repeat_hint')}
          </Txt>
        ) : null}
      </Section>

      <Field label={t('note')} value={note} onChangeText={setNote} placeholder={t('note_ph')} multiline maxLength={200} />

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Txt v="strong">
            {t('total')}
            {weeks > 1 ? ` ${t('per_game')}` : ''}
          </Txt>
          <Txt v="numeral" style={{ fontSize: 32, lineHeight: 34 }}>
            {money(total)}
          </Txt>
        </View>
        <Txt v="small" tone="muted">
          10 × {money(sharePerPlayer(total, 10))} · 12 × {money(sharePerPlayer(total, 12))}
        </Txt>
        <Notice text={t('pay_info')} icon="cash-outline" />
      </Card>
    </Screen>
  );
}

const ticket = StyleSheet.create({
  body: { position: 'absolute', left: Space.lg, right: Space.lg, bottom: Space.lg, gap: 4 },
  eyebrow: { color: Brand.volt, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  time: { fontFamily: Display.black, fontSize: 52, lineHeight: 52, color: '#FFFFFF', letterSpacing: 0.4, transform: [{ skewX: '-7deg' }] },
  venue: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '600' },
});
