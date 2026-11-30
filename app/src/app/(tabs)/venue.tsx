import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Space, usePalette } from '@/constants/theme';
import { isDemo, refreshAll, repo, useProfile } from '@/data';
import { adoptSampleVenue } from '@/data/demo';
import { usePitchLabel } from '@/features/shared';
import { money, useDistrict, useT } from '@/i18n';
import { Button, Card, Empty, Hero, Icon, Loading, Screen, Tag, Txt } from '@/ui/kit';

export default function MyVenue() {
  const t = useT();
  const district = useDistrict();
  const pitchLabel = usePitchLabel();
  const c = usePalette();
  const { data: profile } = useProfile();
  const { data: venues, isLoading } = useQuery({
    queryKey: ['my-venues', profile?.id],
    queryFn: () => repo.listMyVenues(),
    enabled: !!profile,
  });

  if (isLoading) return <Loading />;

  if (!venues?.length) {
    return (
      <Screen topInset>
        <Empty
          icon="football-outline"
          title={t('owner_empty_title')}
          text={t('owner_empty_text')}
          action={
            <View style={{ gap: Space.sm, alignSelf: 'stretch' }}>
              <Button testID="add-venue" icon="add" title={t('add_venue')} onPress={() => router.push('/owner/venue-form')} />
              {isDemo ? (
                <Button
                  testID="try-sample"
                  kind="secondary"
                  title={t('try_sample')}
                  onPress={async () => {
                    await adoptSampleVenue();
                    await refreshAll();
                    router.navigate('/schedule');
                  }}
                />
              ) : null}
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen topInset>
      <Hero title={t('tab_venue')} />
      {venues.map((v) => (
        <Card key={v.id}>
          <View style={{ flexDirection: 'row', gap: Space.md, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="heading">{v.name}</Txt>
              <Txt v="small" tone="muted">
                {district(v.district)} · {v.address}
              </Txt>
            </View>
            {v.published ? null : <Tag label={t('hidden')} tone="warn" />}
          </View>
          <Button
            kind="secondary"
            icon="create-outline"
            title={t('edit')}
            onPress={() => router.push({ pathname: '/owner/venue-form', params: { id: v.id } })}
          />
          {v.pitches.length === 0 ? (
            <Txt tone="muted">{t('no_pitches')}</Txt>
          ) : (
            v.pitches.map((p) => (
              <Card
                key={p.id}
                label={`${p.name}, ${t('edit')}`}
                onPress={() => router.push({ pathname: '/owner/pitch-form', params: { venueId: v.id, id: p.id } })}
                style={{ padding: Space.md, backgroundColor: c.sunken }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="strong">{p.name}</Txt>
                    <Txt v="small" tone="muted">
                      {pitchLabel(p)} · {t('from_price', { price: money(p.basePriceAmd) })}
                    </Txt>
                  </View>
                  {p.active ? null : <Tag label={t('hidden')} tone="warn" />}
                  <Icon name="chevron-forward" tone="muted" />
                </View>
              </Card>
            ))
          )}
          <Button
            testID="add-pitch"
            kind="ghost"
            icon="add"
            title={t('add_pitch')}
            onPress={() => router.push({ pathname: '/owner/pitch-form', params: { venueId: v.id } })}
          />
        </Card>
      ))}
      <Button kind="ghost" icon="add" title={t('add_venue')} onPress={() => router.push('/owner/venue-form')} />
    </Screen>
  );
}
