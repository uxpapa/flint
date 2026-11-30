import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { refreshAll, repo } from '@/data';
import { MAX_OWNER_WEEKS, totalPrice } from '@/domain/engine';
import { formatRange } from '@/domain/time';
import { errorKey, money, useDates, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { Button, Card, Empty, Field, Line, Loading, Notice, Screen, Segmented, Stepper, Txt } from '@/ui/kit';

export default function ManualEntry() {
  const p = useLocalSearchParams<{ venueId: string; pitchId: string; date: string; hour: string }>();
  const t = useT();
  const d = useDates();
  const startHour = Number(p.hour);
  const { data: venue, isLoading } = useQuery({ queryKey: ['venue', p.venueId], queryFn: () => repo.getVenue(p.venueId) });

  const [kind, setKind] = useState<'manual' | 'block'>('manual');
  const [hours, setHours] = useState(1);
  const [weeks, setWeeks] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [skipped, setSkipped] = useState<string[] | null>(null);

  if (isLoading) return <Loading />;
  const pitch = venue?.pitches.find((x) => x.id === p.pitchId);
  if (!venue || !pitch) return <Empty icon="alert-circle-outline" title={t('err_not_found')} />;

  const save = async () => {
    setTried(true);
    if (kind === 'manual' && !name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await repo.createManualBooking({
        source: kind,
        pitchId: pitch.id,
        date: p.date,
        startHour,
        hours,
        weeks,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        note: note.trim(),
      });
      await refreshAll();
      if (res.skippedDates.length) setSkipped(res.skippedDates);
      else router.back();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  if (skipped) {
    return (
      <Screen footer={<Button title={t('done')} onPress={() => router.back()} />}>
        <Notice tone="good" icon="checkmark-circle-outline" text={t('series_created', { n: weeks - skipped.length })} />
        <Notice tone="warn" text={t('series_skipped', { dates: skipped.map(d.short).join(', ') })} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          {error ? <Notice text={t(error)} tone="bad" /> : null}
          <Button testID="save-manual" title={t('save')} onPress={save} loading={busy} />
        </>
      }>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'manual', label: t('kind_booking') },
          { value: 'block', label: t('kind_block') },
        ]}
      />
      <Card>
        <Line icon="calendar-outline">
          <Txt v="strong">
            {d.relative(p.date)} · {formatRange(startHour, hours)}
          </Txt>
          <Txt tone="muted">
            {pitch.name}
            {kind === 'manual' ? ` · ${money(totalPrice(pitch, p.date, startHour, hours))}` : ''}
          </Txt>
        </Line>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt v="strong">{t('duration')}</Txt>
          <Stepper label={t('duration')} value={hours} min={1} max={kind === 'block' ? 12 : 4} format={(n) => t('hours_n', { n })} onChange={setHours} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt v="strong">{t('repeat')}</Txt>
          <Stepper
            label={t('repeat')}
            value={weeks}
            min={1}
            max={MAX_OWNER_WEEKS}
            format={(n) => (n === 1 ? t('once') : t('weeks_n', { n }))}
            onChange={setWeeks}
          />
        </View>
        <Txt v="small" tone="muted">
          {t('repeat_manual_hint')}
        </Txt>
      </Card>
      {kind === 'manual' ? (
        <>
          <Field testID="customer-name" label={t('customer_name')} value={name} onChangeText={setName} autoCapitalize="words" error={tried && !name.trim() ? t('err_required') : null} />
          <Field label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </>
      ) : null}
      <Field label={kind === 'block' ? t('reason') : t('note_plain')} value={note} onChangeText={setNote} maxLength={200} />
    </Screen>
  );
}
