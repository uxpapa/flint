import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Brand, Display, Radius, Space } from '@/constants/theme';
import { isDemo, repo } from '@/data';
import { currentHour, formatHour, nextDays, today } from '@/domain/time';
import { DISTRICTS, type Cover, type District, type PitchFormat, type VenueFilter, type VenueSummary } from '@/domain/types';
import { DayStrip } from '@/features/shared';
import { money, useDistrict, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { PitchCover } from '@/ui/art';
import { Button, Chip, ChipRow, Empty, Field, Hero, Loading, PressableScale, Rise, Screen, Tag, Txt } from '@/ui/kit';

const FORMATS: PitchFormat[] = ['5x5', '6x6', '7x7', '8x8', '11x11'];
const COVERS: Cover[] = ['indoor', 'covered', 'outdoor'];
const HOURS = Array.from({ length: 18 }, (_, i) => i + 8);

export default function Explore() {
  const t = useT();
  const districtLabel = useDistrict();
  const [date, setDate] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [district, setDistrict] = useState<District | null>(null);
  const [format, setFormat] = useState<PitchFormat | null>(null);
  const [cover, setCover] = useState<Cover | null>(null);
  const [query, setQuery] = useState('');
  const [showDistricts, setShowDistricts] = useState(false);

  const filter: VenueFilter = useMemo(
    () => ({ date, hour: date ? hour : null, district, format, cover, query }),
    [date, hour, district, format, cover, query],
  );
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['venues', filter],
    queryFn: () => repo.listVenues(filter),
  });

  const dates = useMemo(() => nextDays(today(), 14), []);
  const hours = date === today() ? HOURS.filter((h) => h > currentHour()) : HOURS;
  const filtered = !!(date || district || format || cover || query);
  const clear = () => {
    setDate(null);
    setHour(null);
    setDistrict(null);
    setFormat(null);
    setCover(null);
    setQuery('');
  };

  return (
    <Screen topInset>
      <Hero
        eyebrow={t('explore_sub')}
        title={t('explore_title')}
        right={isDemo ? <Tag label={t('demo_badge')} tone="warn" /> : undefined}
      />

      <Field
        label={t('search_placeholder')}
        hideLabel
        icon="search-outline"
        value={query}
        onChangeText={setQuery}
        placeholder={t('search_placeholder')}
        returnKeyType="search"
        autoCorrect={false}
      />

      <View style={{ gap: Space.sm }}>
        <DayStrip
          dates={dates}
          value={date}
          onChange={(d) => {
            setDate(d);
            if (!d) setHour(null);
          }}
          anyLabel={t('any_day')}
        />
        {date ? (
          <ChipRow>
            <Chip label={t('any_time')} selected={hour === null} onPress={() => setHour(null)} />
            {hours.map((h) => (
              <Chip
                key={h}
                testID={`hour-${h}`}
                label={formatHour(h)}
                selected={hour === h}
                onPress={() => setHour(h)}
              />
            ))}
          </ChipRow>
        ) : null}
        <ChipRow>
          <Chip
            icon="location-outline"
            label={district ? districtLabel(district) : t('all_districts')}
            selected={!!district || showDistricts}
            onPress={() => setShowDistricts((v) => !v)}
          />
          {COVERS.map((cv) => (
            <Chip
              key={cv}
              label={t(`cover_${cv}` as Key)}
              selected={cover === cv}
              onPress={() => setCover(cover === cv ? null : cv)}
            />
          ))}
          {FORMATS.map((f) => (
            <Chip key={f} label={f} selected={format === f} onPress={() => setFormat(format === f ? null : f)} />
          ))}
        </ChipRow>
        {showDistricts ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
            <Chip
              label={t('all_districts')}
              selected={!district}
              onPress={() => {
                setDistrict(null);
                setShowDistricts(false);
              }}
            />
            {DISTRICTS.map((d) => (
              <Chip
                key={d}
                label={districtLabel(d)}
                selected={district === d}
                onPress={() => {
                  setDistrict(d);
                  setShowDistricts(false);
                }}
              />
            ))}
          </View>
        ) : null}
      </View>

      {isLoading ? (
        <Loading />
      ) : isError ? (
        <Empty icon="cloud-offline-outline" title={t('err_unknown')} action={<Button title={t('retry')} onPress={() => refetch()} />} />
      ) : data && data.length === 0 ? (
        <Empty
          icon="search-outline"
          title={t('no_results_title')}
          text={t('no_results_text')}
          action={filtered ? <Button kind="secondary" title={t('clear_filters')} onPress={clear} /> : undefined}
        />
      ) : (
        <View style={{ gap: Space.lg }}>
          <Txt v="label" tone="muted">
            {t('results_n', { n: data?.length ?? 0 })}
          </Txt>
          {data?.map((r, i) => (
            <Rise key={r.venue.id} index={i}>
              <VenueCard r={r} date={date} hour={date ? hour : null} />
            </Rise>
          ))}
        </View>
      )}
    </Screen>
  );
}

function VenueCard({ r, date, hour }: { r: VenueSummary; date: string | null; hour: number | null }) {
  const t = useT();
  const districtLabel = useDistrict();
  const { venue } = r;
  const formats = [...new Set(venue.pitches.map((p) => p.format))].join(' · ');
  const covers = [...new Set(venue.pitches.map((p) => t(`cover_${p.cover}` as Key)))].join(' · ');
  const price =
    r.minPriceAmd === r.maxPriceAmd
      ? `${money(r.minPriceAmd)}${t('per_hour')}`
      : `${t('from_price', { price: money(r.minPriceAmd) })}${t('per_hour')}`;
  const free = r.freeHours ?? [];
  const shown = hour != null ? [] : free.filter((h) => h >= 17).concat(free.filter((h) => h < 17)).slice(0, 5);

  const goTo = (h: number | null) =>
    router.push({
      pathname: '/venue/[id]',
      params: { id: venue.id, ...(date ? { date } : {}), ...(h != null ? { hour: String(h) } : {}) },
    });

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${venue.name}, ${districtLabel(venue.district)}, ${price}`}
      onPress={() => goTo(hour)}
      style={{ gap: Space.md }}>
      <PitchCover seed={venue.id}>
        <View style={styles.coverTop}>
          <CoverTag label={formats} />
          <CoverTag label={covers} />
          {venue.autoConfirm ? <CoverTag label={t('instant')} icon solid /> : null}
        </View>
        <View style={styles.coverBottom}>
          <Text style={styles.coverName} numberOfLines={2}>
            {venue.name}
          </Text>
        </View>
      </PitchCover>
      <View style={{ gap: 2 }}>
        <Txt v="small" tone="muted" numberOfLines={1}>
          {districtLabel(venue.district)} · {venue.address}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Space.md }}>
          <Txt v="numeral" style={{ fontSize: 22 }}>
            {price}
          </Txt>
          {hour != null ? (
            <Txt v="small" tone="good" style={{ fontWeight: '700' }}>
              {t('free_at')} {formatHour(hour)}
            </Txt>
          ) : shown.length ? (
            <Txt v="small" tone="good" numberOfLines={1} style={{ fontWeight: '700', flexShrink: 1 }}>
              {shown.sort((a, b) => a - b).map(formatHour).join('  ')}
              {free.length > shown.length ? `  ${t('more_n', { n: free.length - shown.length })}` : ''}
            </Txt>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

function CoverTag({ label, solid, icon }: { label: string; solid?: boolean; icon?: boolean }) {
  return (
    <View style={[styles.coverTag, solid && { backgroundColor: Brand.volt }]}>
      <Text style={[styles.coverTagText, solid && { color: Brand.ink }]}>
        {icon ? '⚡ ' : ''}
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  coverTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: Space.md },
  coverBottom: { position: 'absolute', left: Space.lg, right: Space.lg, bottom: Space.md },
  coverName: {
    fontFamily: Display.black,
    fontSize: 34,
    lineHeight: 34,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    color: '#FFFFFF',
    transform: [{ skewX: '-7deg' }],
  },
  coverTag: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  coverTagText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
});
