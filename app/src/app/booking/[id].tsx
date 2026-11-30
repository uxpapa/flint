import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';

import { Brand, Display, Space } from '@/constants/theme';
import { refreshAll, repo, useProfile } from '@/data';
import { CANCEL_CUTOFF_HOURS, canPlayerCancel, holdsSlot, isUpcoming, sharePerPlayer } from '@/domain/engine';
import { formatRange } from '@/domain/time';
import { callPhone, openMaps, StatusTag, useNow } from '@/features/shared';
import { errorKey, money, useDates, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { PitchCover } from '@/ui/art';
import { Button, Card, Empty, Line, Loading, Notice, Screen, Section, Stepper, Tag, Txt } from '@/ui/kit';

export default function BookingScreen() {
  const { id, made, skipped } = useLocalSearchParams<{ id: string; made?: string; skipped?: string }>();
  const t = useT();
  const d = useDates();
  const now = useNow();
  const { data: profile } = useProfile();
  const { data: b, isLoading, isError } = useQuery({ queryKey: ['booking', id], queryFn: () => repo.getBooking(id) });

  const [players, setPlayers] = useState(10);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [copied, setCopied] = useState(false);

  if (isLoading) return <Loading />;
  if (isError || !b) return <Empty icon="alert-circle-outline" title={t('err_not_found')} />;

  const isMine = !!profile && b.userId === profile.id;
  const asOwner = !isMine;
  const live = holdsSlot(b);
  const upcoming = isUpcoming(b, now);
  const when = `${d.relative(b.date)} · ${formatRange(b.startHour, b.hours)}`;
  const each = sharePerPlayer(b.priceAmd, players);

  const act = async (fn: () => Promise<void>, leave = false) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refreshAll();
      setAsking(false);
      if (leave && router.canGoBack()) router.back();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    const message = t('share_msg', {
      date: d.full(b.date),
      time: formatRange(b.startHour, b.hours),
      venue: b.venueName,
      pitch: b.pitchName,
      address: b.venueAddress,
      total: money(b.priceAmd),
      each: money(each),
      n: players,
    });
    try {
      if (Platform.OS === 'web') {
        const nav = globalThis.navigator;
        if (nav?.share) await nav.share({ text: message });
        else await nav?.clipboard?.writeText(message);
        setCopied(true);
      } else {
        await Share.share({ message });
      }
    } catch {
      // The user closed the share sheet.
    }
  };

  const madeN = Number(made ?? 0);

  return (
    <Screen>
      {madeN > 0 ? (
        <Notice
          tone="good"
          icon="checkmark-circle-outline"
          text={[
            t(b.status === 'confirmed' ? 'booked_ok' : 'requested_ok'),
            madeN > 1 ? t('series_created', { n: madeN }) : '',
          ]
            .filter(Boolean)
            .join(' ')}
        />
      ) : null}
      {skipped ? (
        <Notice tone="warn" text={t('series_skipped', { dates: skipped.split(',').map(d.short).join(', ') })} />
      ) : null}

      <PitchCover seed={b.venueId} height={200} style={{ opacity: live ? 1 : 0.55 }}>
        <View style={ticket.body} accessibilityLabel={when}>
          <Text style={ticket.eyebrow}>{d.relative(b.date)}</Text>
          <Text style={ticket.time}>{formatRange(b.startHour, b.hours)}</Text>
          <Text style={ticket.venue} numberOfLines={1}>
            {b.venueName} · {b.pitchName}
          </Text>
        </View>
      </PitchCover>
      <Card>
        <View style={{ flexDirection: 'row', gap: Space.sm, flexWrap: 'wrap' }}>
          <StatusTag status={b.status} />
          {b.seriesId ? <Tag label={t('weekly_series')} tone="info" icon="repeat" /> : null}
          {asOwner ? <Tag label={t(`source_${b.source}` as Key)} /> : null}
        </View>
        {!asOwner ? (
          <Line icon="location-outline">
            <Txt>{b.venueAddress}</Txt>
          </Line>
        ) : null}
        {asOwner && (b.customerName || b.customerPhone) ? (
          <Line icon="person-outline">
            <Txt v="strong">{b.customerName}</Txt>
            <Txt tone="muted">{b.customerPhone}</Txt>
          </Line>
        ) : null}
        {b.note ? (
          <Line icon="chatbubble-outline">
            <Txt>{b.note}</Txt>
          </Line>
        ) : null}
        {b.source !== 'block' ? (
          <Line icon="cash-outline">
            <Txt v="strong">{money(b.priceAmd)}</Txt>
            <Txt v="small" tone="muted">
              {t('pay_at_venue')}
            </Txt>
          </Line>
        ) : null}
        <View style={{ flexDirection: 'row', gap: Space.sm }}>
          {asOwner ? (
            b.customerPhone ? (
              <Button kind="secondary" icon="call-outline" title={t('call_customer')} onPress={() => callPhone(b.customerPhone)} style={{ flex: 1 }} />
            ) : null
          ) : (
            <>
              <Button
                kind="secondary"
                icon="map-outline"
                title={t('map')}
                onPress={() => openMaps({ lat: null, lng: null, address: b.venueAddress, name: b.venueName })}
                style={{ flex: 1 }}
              />
              <Button kind="secondary" icon="call-outline" title={t('call')} onPress={() => callPhone(b.venuePhone)} style={{ flex: 1 }} />
            </>
          )}
        </View>
      </Card>

      {isMine && live && upcoming ? (
        <Section title={t('split_title')}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt v="strong">{t('players')}</Txt>
              <Stepper label={t('players')} value={players} onChange={setPlayers} min={2} max={30} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: Space.sm }}>
              <Txt v="display" testID="each">
                {money(each)}
              </Txt>
              <Txt tone="muted">{t('each')}</Txt>
            </View>
            <Button testID="share" icon="share-outline" title={copied ? t('done') : t('share')} onPress={share} />
          </Card>
        </Section>
      ) : null}

      {error ? <Notice text={t(error)} tone="bad" icon="alert-circle-outline" /> : null}

      {asOwner && b.status === 'pending' ? (
        <View style={{ flexDirection: 'row', gap: Space.sm }}>
          <Button kind="danger" title={t('decline')} loading={busy} onPress={() => act(() => repo.respondToBooking(b.id, false))} style={{ flex: 1 }} />
          <Button testID="accept" title={t('confirm')} loading={busy} onPress={() => act(() => repo.respondToBooking(b.id, true))} style={{ flex: 1 }} />
        </View>
      ) : null}

      {asOwner && b.status === 'confirmed' ? (
        <View style={{ gap: Space.sm }}>
          {b.source !== 'block' && !upcoming ? (
            <Button kind="secondary" title={t('mark_no_show')} loading={busy} onPress={() => act(() => repo.ownerSetStatus(b.id, 'no_show'))} />
          ) : null}
          {upcoming ? (
            asking ? (
              <>
                <Button
                  kind="danger"
                  title={t(b.source === 'block' ? 'remove_block' : 'cancel_this')}
                  loading={busy}
                  onPress={() => act(() => repo.ownerSetStatus(b.id, 'cancelled'), true)}
                />
                {b.seriesId ? (
                  <Button kind="danger" title={t('cancel_series')} loading={busy} onPress={() => act(() => repo.ownerSetStatus(b.id, 'cancelled', true), true)} />
                ) : null}
              </>
            ) : (
              <Button kind="ghost" title={t(b.source === 'block' ? 'remove_block' : 'remove_entry')} onPress={() => setAsking(true)} />
            )
          ) : null}
        </View>
      ) : null}

      {isMine && live && upcoming ? (
        canPlayerCancel(b, now) ? (
          <View style={{ gap: Space.sm }}>
            {asking ? (
              <>
                <Button testID="cancel-one" kind="danger" title={t('cancel_this')} loading={busy} onPress={() => act(() => repo.cancelBooking(b.id))} />
                {b.seriesId ? (
                  <Button kind="danger" title={t('cancel_series')} loading={busy} onPress={() => act(() => repo.cancelBooking(b.id, true))} />
                ) : null}
              </>
            ) : (
              <Button testID="cancel" kind="ghost" title={t('cancel_this')} onPress={() => setAsking(true)} />
            )}
            <Txt v="small" tone="muted" style={{ textAlign: 'center' }}>
              {t('cancel_until', { n: CANCEL_CUTOFF_HOURS })}
            </Txt>
          </View>
        ) : (
          <Notice text={t('err_too_late')} tone="warn" />
        )
      ) : null}
    </Screen>
  );
}

const ticket = StyleSheet.create({
  body: { position: 'absolute', left: Space.lg, right: Space.lg, bottom: Space.lg, gap: 4 },
  eyebrow: { color: Brand.volt, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  time: { fontFamily: Display.black, fontSize: 52, lineHeight: 52, color: '#FFFFFF', letterSpacing: 0.4, transform: [{ skewX: '-7deg' }] },
  venue: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '600' },
});
