import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { refreshAll, repo } from '@/data';
import { formatHour } from '@/domain/time';
import type { Cover, DayHours, Pitch, PitchFormat, PriceRule, Surface } from '@/domain/types';
import { errorKey, useDates, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { Button, Card, Chip, Field, Loading, Notice, Screen, Section, Stepper, ToggleRow, Txt } from '@/ui/kit';

const FORMATS: PitchFormat[] = ['5x5', '6x6', '7x7', '8x8', '11x11'];
const SURFACES: Surface[] = ['artificial', 'parquet', 'rubber', 'natural'];
const COVERS: Cover[] = ['indoor', 'covered', 'outdoor'];
const DEFAULT_HOURS: DayHours = { open: 9, close: 24 };
/** Latest closing time: 04:00 the next morning. */
const MAX_CLOSE = 28;

type Rule = Omit<PriceRule, 'priceAmd'> & { price: string };

function StepRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm }}>
      <Txt tone="muted">{label}</Txt>
      {children}
    </View>
  );
}

export default function PitchFormScreen() {
  const { venueId, id } = useLocalSearchParams<{ venueId: string; id?: string }>();
  const { data: venue, isLoading } = useQuery({ queryKey: ['venue', venueId], queryFn: () => repo.getVenue(venueId) });
  if (isLoading) return <Loading />;
  return <PitchForm key={id ?? 'new'} venueId={venueId} existing={venue?.pitches.find((p) => p.id === id)} />;
}

function PitchForm({ venueId, existing }: { venueId: string; existing?: Pitch }) {
  const t = useT();
  const { days } = useDates();
  const id = existing?.id;

  const [name, setName] = useState(existing?.name ?? '');
  const [format, setFormat] = useState<PitchFormat>(existing?.format ?? '5x5');
  const [surface, setSurface] = useState<Surface>(existing?.surface ?? 'artificial');
  const [cover, setCover] = useState<Cover>(existing?.cover ?? 'outdoor');
  const [price, setPrice] = useState(existing ? String(existing.basePriceAmd) : '');
  const [hours, setHours] = useState<(DayHours | null)[]>(
    existing?.hours ?? Array.from({ length: 7 }, () => ({ ...DEFAULT_HOURS })),
  );
  const [rules, setRules] = useState<Rule[]>(
    existing?.priceRules.map(({ priceAmd, ...r }) => ({ ...r, price: String(priceAmd) })) ?? [],
  );
  const [active, setActive] = useState(existing?.active ?? true);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);

  const amount = (s: string) => {
    const n = Number(s.replace(/[^\d]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const setDay = (i: number, h: DayHours | null) => setHours(hours.map((x, j) => (j === i ? h : x)));
  const setRule = (i: number, patch: Partial<Rule>) => setRules(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const rulesOk = rules.every((r) => amount(r.price) && r.toHour > r.fromHour && r.days.length > 0);
  const valid = !!name.trim() && !!amount(price) && rulesOk;

  const save = async () => {
    setTried(true);
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await repo.savePitch({
        id,
        venueId,
        name: name.trim(),
        format,
        surface,
        cover,
        basePriceAmd: amount(price)!,
        hours,
        priceRules: rules.map(({ price: p, ...r }) => ({ ...r, priceAmd: amount(p)! })),
        active,
      });
      await refreshAll();
      router.back();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const chips = <T extends string>(all: T[], value: T, set: (v: T) => void, label: (v: T) => string) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
      {all.map((v) => (
        <Chip key={v} label={label(v)} selected={value === v} onPress={() => set(v)} />
      ))}
    </View>
  );

  return (
    <Screen
      footer={
        <>
          {error ? <Notice text={t(error)} tone="bad" /> : null}
          <Button testID="save-pitch" title={t('save')} onPress={save} loading={busy} />
        </>
      }>
      <Field testID="pitch-name" label={t('pitch_name')} value={name} onChangeText={setName} error={tried && !name.trim() ? t('err_required') : null} />
      <Section title={t('size')}>{chips(FORMATS, format, setFormat, (v) => v)}</Section>
      <Section title={t('type')}>{chips(COVERS, cover, setCover, (v) => t(`cover_${v}` as Key))}</Section>
      <Section title={t('surface')}>{chips(SURFACES, surface, setSurface, (v) => t(`surface_${v}` as Key))}</Section>
      <Field
        testID="pitch-price"
        label={t('base_price')}
        value={price}
        onChangeText={setPrice}
        keyboardType="number-pad"
        placeholder="15000"
        error={tried && !amount(price) ? t('err_price') : null}
      />

      <Section title={t('opening_hours')}>
        <Card>
          {hours.map((h, i) => (
            <View key={i} style={{ gap: Space.sm }}>
              <ToggleRow label={days[i]} hint={h ? undefined : t('closed')} value={!!h} onChange={(on) => setDay(i, on ? { ...DEFAULT_HOURS } : null)} />
              {h ? (
                <>
                  <StepRow label={t('opens')}>
                    <Stepper label={`${days[i]}, ${t('opens')}`} value={h.open} min={0} max={Math.min(h.close - 1, 23)} format={formatHour} onChange={(v) => setDay(i, { ...h, open: v })} />
                  </StepRow>
                  <StepRow label={t('closes')}>
                    <Stepper label={`${days[i]}, ${t('closes')}`} value={h.close} min={h.open + 1} max={MAX_CLOSE} format={formatHour} onChange={(v) => setDay(i, { ...h, close: v })} />
                  </StepRow>
                </>
              ) : null}
            </View>
          ))}
          <Button kind="secondary" title={t('copy_all')} onPress={() => setHours(hours.map(() => (hours[0] ? { ...hours[0] } : null)))} />
        </Card>
      </Section>

      <Section title={t('peak_prices')}>
        <Txt v="small" tone="muted">
          {t('peak_hint')}
        </Txt>
        {rules.map((r, i) => (
          <Card key={r.id || i}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
              {days.map((dn, di) => {
                const on = r.days.includes(di);
                return (
                  <Chip
                    key={di}
                    label={dn}
                    selected={on}
                    onPress={() => setRule(i, { days: on ? r.days.filter((x) => x !== di) : [...r.days, di].sort() })}
                  />
                );
              })}
            </View>
            <StepRow label={t('start')}>
              <Stepper label={t('start')} value={r.fromHour} min={0} max={r.toHour - 1} format={formatHour} onChange={(v) => setRule(i, { fromHour: v })} />
            </StepRow>
            <StepRow label={t('until')}>
              <Stepper label={t('until')} value={r.toHour} min={r.fromHour + 1} max={MAX_CLOSE} format={formatHour} onChange={(v) => setRule(i, { toHour: v })} />
            </StepRow>
            <Field
              label={t('base_price')}
              value={r.price}
              onChangeText={(v) => setRule(i, { price: v })}
              keyboardType="number-pad"
              error={tried && !amount(r.price) ? t('err_price') : tried && r.days.length === 0 ? t('err_required') : null}
            />
            <Button kind="ghost" icon="trash-outline" title={t('remove')} onPress={() => setRules(rules.filter((_, j) => j !== i))} />
          </Card>
        ))}
        <Button
          kind="secondary"
          icon="add"
          title={t('add_rule')}
          onPress={() => setRules([...rules, { id: '', days: [0, 1, 2, 3, 4], fromHour: 18, toHour: 24, price: '' }])}
        />
      </Section>

      <Card>
        <ToggleRow label={t('bookable')} hint={t('bookable_hint')} value={active} onChange={setActive} />
      </Card>
    </Screen>
  );
}
