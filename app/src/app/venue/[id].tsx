import { useQueries, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Display, Radius, Space, usePalette } from '@/constants/theme';
import { repo, useProfile } from '@/data';
import { maxDuration, totalPrice } from '@/domain/engine';
import { formatHour, formatRange, nextDays, today } from '@/domain/time';
import type { Pitch, Slot } from '@/domain/types';
import { callPhone, DayStrip, openMaps, usePitchLabel } from '@/features/shared';
import { money, useDates, useDistrict, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { PitchCover } from '@/ui/art';
import { Button, Card, Chip, Empty, Icon, Loading, Notice, Screen, Section, Tag, Txt } from '@/ui/kit';

export default function VenueScreen() {
  const params = useLocalSearchParams<{ id: string; date?: string; hour?: string }>();
  const t = useT();
  const d = useDates();
  const district = useDistrict();
  const pitchLabel = usePitchLabel();
  const { data: profile } = useProfile();

  const { data: venue, isLoading, isError } = useQuery({
    queryKey: ['venue', params.id],
    queryFn: () => repo.getVenue(params.id),
  });

  const dates = useMemo(() => nextDays(today(), 14), []);
  const [date, setDate] = useState(params.date && dates.includes(params.date) ? params.date : dates[0]);
  const [pitchId, setPitchId] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(params.hour ? Number(params.hour) : null);
  const [hours, setHours] = useState(1);

  const pitches = venue?.pitches.filter((p) => p.active) ?? [];
  // Availability of every pitch for the day: shows free counts and lets a
  // time chosen in search land on a pitch where that time is actually free.
  const allSlots = useQueries({
    queries: pitches.map((p) => ({
      queryKey: ['slots', p.id, date, profile?.id],
      queryFn: () => repo.getSlots(p.id, date),
    })),
  });
  const isFree = (i: number, hour: number) => allSlots[i]?.data?.some((s) => s.hour === hour && s.state === 'free');
  const wanted = params.hour ? Number(params.hour) : null;
  const suggested = wanted != null ? pitches.findIndex((_, i) => isFree(i, wanted)) : -1;
  const chosen = pitches.findIndex((p) => p.id === pitchId);
  const index = chosen >= 0 ? chosen : Math.max(suggested, 0);
  const pitch: Pitch | undefined = pitches[index];
  const slots = allSlots[index]?.data;
  const slotsLoading = allSlots[index]?.isLoading;

  if (isLoading) return <Loading />;
  if (isError || !venue) return <Empty icon="alert-circle-outline" title={t('err_not_found')} />;

  // The preselected hour may be taken on this pitch — only keep a valid selection.
  const max = slots && start != null ? maxDuration(slots, start) : 0;
  const selStart = max > 0 ? start : null;
  const selHours = Math.min(hours, Math.max(max, 1));
  const total = pitch && selStart != null ? totalPrice(pitch, date, selStart, selHours) : 0;

  const pick = (s: Slot) => {
    if (s.state !== 'free') return;
    setStart(s.hour === selStart ? null : s.hour);
    setHours(1);
  };

  const proceed = () => {
    if (!pitch || selStart == null) return;
    const next = {
      pathname: '/book' as const,
      params: { pitchId: pitch.id, venueId: venue.id, date, hour: String(selStart), hours: String(selHours) },
    };
    if (profile?.fullName) router.push(next);
    else router.push({ pathname: '/sign-in', params: { next: JSON.stringify(next) } });
  };

  const footer =
    pitch && selStart != null ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
        <View style={{ flex: 1 }}>
          <Txt v="numeral">{money(total)}</Txt>
          <Txt v="small" tone="muted" numberOfLines={1}>
            {d.relative(date)} · {formatRange(selStart, selHours)}
          </Txt>
        </View>
        <Button testID="book" title={t('book')} onPress={proceed} style={{ minWidth: 150 }} />
      </View>
    ) : undefined;

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: venue.name }} />
      <PitchCover seed={venue.id} height={210}>
        <View style={{ position: 'absolute', left: Space.lg, right: Space.lg, bottom: Space.lg, gap: 6 }}>
          <Text accessibilityRole="header" style={styles.coverName}>
            {venue.name}
          </Text>
          <Text style={styles.coverMeta} numberOfLines={2}>
            {district(venue.district)} · {venue.address}
          </Text>
        </View>
      </PitchCover>
      <View style={{ gap: Space.md }}>
        <Tag
          label={t(venue.autoConfirm ? 'instant' : 'by_request')}
          tone={venue.autoConfirm ? 'solid' : 'muted'}
          icon={venue.autoConfirm ? 'flash' : 'time-outline'}
        />
        <View style={{ flexDirection: 'row', gap: Space.sm }}>
          <Button kind="secondary" icon="map-outline" title={t('map')} onPress={() => openMaps(venue)} style={{ flex: 1 }} />
          <Button kind="secondary" icon="call-outline" title={t('call')} onPress={() => callPhone(venue.phone)} style={{ flex: 1 }} />
        </View>
      </View>

      {pitches.length === 0 ? (
        <Notice text={t('no_pitches')} tone="warn" />
      ) : (
        <>
          {pitches.length > 1 ? (
            <Section title={t('choose_pitch')}>
              <View style={{ gap: Space.sm }}>
                {pitches.map((p, i) => {
                  const on = p.id === pitch?.id;
                  const free = allSlots[i]?.data?.filter((s) => s.state === 'free').length;
                  return (
                    <PitchOption
                      key={p.id}
                      title={p.name}
                      sub={`${pitchLabel(p)}${free != null ? ` · ${t('legend_free')}: ${free}` : ''}`}
                      selected={on}
                      onPress={() => {
                        setPitchId(p.id);
                        setStart(null);
                      }}
                    />
                  );
                })}
              </View>
            </Section>
          ) : pitch ? (
            <Card>
              <Txt v="strong">{pitch.name}</Txt>
              <Txt tone="muted">{pitchLabel(pitch)}</Txt>
            </Card>
          ) : null}

          <Section title={t('choose_day')}>
            <DayStrip
              dates={dates}
              value={date}
              onChange={(v) => {
                if (v) setDate(v);
                setStart(null);
              }}
            />
          </Section>

          <Section title={t('choose_time')} right={<Legend />}>
            {slotsLoading || !slots ? (
              <Loading />
            ) : slots.length === 0 ? (
              <Notice text={t('closed_day')} />
            ) : (
              <>
                {!slots.some((s) => s.state === 'free') ? <Notice text={t('no_free_left')} /> : null}
                <View style={styles.grid}>
                  {slots.map((s) => (
                    <SlotCell
                      key={s.hour}
                      slot={s}
                      selected={selStart != null && s.hour >= selStart && s.hour < selStart + selHours}
                      onPress={() => pick(s)}
                    />
                  ))}
                </View>
              </>
            )}
          </Section>

          {selStart != null && max > 1 ? (
            <Section title={t('duration')}>
              <View style={{ flexDirection: 'row', gap: Space.sm }}>
                {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                  <Chip
                    key={n}
                    testID={`dur-${n}`}
                    label={t('hours_n', { n })}
                    selected={selHours === n}
                    onPress={() => setHours(n)}
                  />
                ))}
              </View>
            </Section>
          ) : null}
        </>
      )}

      {venue.description ? (
        <Section title={t('about')}>
          <Txt tone="muted">{venue.description}</Txt>
        </Section>
      ) : null}
      {venue.amenities.length ? (
        <Section title={t('amenities')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
            {venue.amenities.map((a) => (
              <Tag key={a} label={t(`amenity_${a}` as Key)} />
            ))}
          </View>
        </Section>
      ) : null}
    </Screen>
  );
}

function PitchOption({ title, sub, selected, onPress }: { title: string; sub: string; selected: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.pitch,
        { backgroundColor: c.surface, borderColor: selected ? c.ink : 'transparent', borderWidth: 2 },
      ]}>
      <View style={{ flex: 1 }}>
        <Txt v="strong">{title}</Txt>
        <Txt v="small" tone="muted">
          {sub}
        </Txt>
      </View>
      <Icon name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={24} tone={selected ? 'ink' : 'muted'} />
    </Pressable>
  );
}

function SlotCell({ slot, selected, onPress }: { slot: Slot; selected: boolean; onPress: () => void }) {
  const c = usePalette();
  const t = useT();
  const free = slot.state === 'free';
  const mine = slot.state === 'mine';
  const bg = selected ? c.primary : free ? c.surface : mine ? c.goodSoft : 'transparent';
  const fg = selected ? 'primaryInk' : free ? 'ink' : mine ? 'good' : 'muted';
  const label = `${formatHour(slot.hour)}, ${free ? money(slot.priceAmd) : t(mine ? 'legend_mine' : 'legend_taken')}`;
  return (
    <Pressable
      testID={`slot-${slot.hour}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !free, selected }}
      disabled={!free}
      onPress={onPress}
      style={[
        styles.slot,
        { backgroundColor: bg, borderColor: free || selected || mine ? 'transparent' : c.line },
        !free && !mine && { opacity: 0.55 },
      ]}>
      <Txt v="numeral" tone={fg} style={!free && !mine ? { textDecorationLine: 'line-through' } : undefined}>
        {formatHour(slot.hour)}
      </Txt>
      <Txt v="small" tone={selected ? 'primaryInk' : 'muted'} style={{ fontSize: 12, fontWeight: '600' }}>
        {free ? money(slot.priceAmd) : slot.state === 'past' ? '—' : t(mine ? 'legend_mine' : 'legend_taken')}
      </Txt>
    </Pressable>
  );
}

function Legend() {
  const c = usePalette();
  const t = useT();
  const dot = (color: string, border: string, label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, borderWidth: 1, borderColor: border }} />
      <Txt v="small" tone="muted">
        {label}
      </Txt>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: Space.md }}>
      {dot(c.surface, c.surface, t('legend_free'))}
      {dot('transparent', c.line, t('legend_taken'))}
    </View>
  );
}

const styles = StyleSheet.create({
  coverName: {
    fontFamily: Display.black,
    fontSize: 44,
    lineHeight: 44,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    color: '#FFFFFF',
    transform: [{ skewX: '-7deg' }],
  },
  coverMeta: { color: 'rgba(255,255,255,0.82)', fontSize: 14, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  slot: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 68,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pitch: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderRadius: Radius.md, padding: Space.md, minHeight: 60 },
});
