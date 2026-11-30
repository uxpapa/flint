import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { repo, useProfile } from '@/data';
import { isUpcoming } from '@/domain/engine';
import { slotStartMs } from '@/domain/time';
import { BookingCard, useNow } from '@/features/shared';
import { useT } from '@/i18n';
import { Button, Empty, Hero, Loading, Rise, Screen, Segmented } from '@/ui/kit';

export default function MyBookings() {
  const t = useT();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const { data, isLoading } = useQuery({
    queryKey: ['my-bookings', profile?.id],
    queryFn: () => repo.listMyBookings(),
    enabled: !!profile,
  });

  const now = useNow();
  const at = (b: { date: string; startHour: number }) => slotStartMs(b.date, b.startHour);
  const upcoming = (data ?? [])
    .filter((b) => isUpcoming(b, now) && (b.status === 'pending' || b.status === 'confirmed'))
    .sort((a, b) => at(a) - at(b));
  const past = (data ?? []).filter((b) => !upcoming.includes(b)).sort((a, b) => at(b) - at(a));
  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <Screen topInset>
      <Hero title={t('tab_bookings')} />
      {profileLoading ? (
        <Loading />
      ) : !profile ? (
        <Empty
          icon="person-circle-outline"
          title={t('signin_to_see')}
          action={<Button title={t('sign_in')} onPress={() => router.push('/sign-in')} />}
        />
      ) : (
        <>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'upcoming', label: `${t('upcoming')}${upcoming.length ? ` · ${upcoming.length}` : ''}` },
              { value: 'past', label: t('past') },
            ]}
          />
          {isLoading ? (
            <Loading />
          ) : list.length === 0 ? (
            <Empty
              icon="football-outline"
              title={t('no_bookings_title')}
              text={t(tab === 'upcoming' ? 'no_bookings_text' : 'no_past_text')}
              action={tab === 'upcoming' ? <Button title={t('find_pitch')} onPress={() => router.navigate('/')} /> : undefined}
            />
          ) : (
            <View style={{ gap: Space.md }}>
              {list.map((b, i) => (
                <Rise key={b.id} index={i}>
                  <BookingCard booking={b} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} />
                </Rise>
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
