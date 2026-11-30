import { router } from 'expo-router';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { isDemo, queryClient, refreshAll, repo, useProfile } from '@/data';
import { resetDemo } from '@/data/demo';
import { LANGS, useApp } from '@/i18n';
import { Button, Card, Chip, Hero, Notice, Screen, Section, ToggleRow, Txt } from '@/ui/kit';

export default function ProfileScreen() {
  const { t, lang, setLang, mode, setMode } = useApp();
  const { data: profile } = useProfile();

  const switchMode = async (owner: boolean) => {
    if (owner && !profile?.fullName) {
      router.push('/sign-in');
      return;
    }
    if (owner && profile && !profile.isOwner) {
      queryClient.setQueryData(['profile'], await repo.updateProfile({ isOwner: true }));
    }
    setMode(owner ? 'owner' : 'player');
    router.replace(owner ? '/schedule' : '/');
  };

  const signOut = async () => {
    await repo.signOut();
    setMode('player');
    queryClient.setQueryData(['profile'], null);
    await refreshAll();
    router.replace('/');
  };

  return (
    <Screen topInset>
      <Hero title={profile?.fullName || t('tab_profile')} eyebrow={profile?.phone} />

      {profile ? null : (
        <Card>
          <Txt tone="muted">{t('guest_text')}</Txt>
          <Button testID="profile-sign-in" title={t('sign_in')} onPress={() => router.push('/sign-in')} />
        </Card>
      )}

      <Card>
        <ToggleRow label={t('mode_title')} hint={t('mode_hint')} value={mode === 'owner'} onChange={switchMode} />
      </Card>

      <Section title={t('language')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {LANGS.map((l) => (
            <Chip key={l.code} testID={`lang-${l.code}`} label={l.label} selected={lang === l.code} onPress={() => setLang(l.code)} />
          ))}
        </View>
      </Section>

      {isDemo ? (
        <>
          <Notice text={t('demo_text')} tone="warn" />
          <Button
            kind="secondary"
            title={t('reset_demo')}
            onPress={async () => {
              await resetDemo();
              setMode('player');
              queryClient.setQueryData(['profile'], null);
              await refreshAll();
            }}
          />
        </>
      ) : null}

      {profile ? <Button kind="ghost" title={t('sign_out')} onPress={signOut} /> : null}
    </Screen>
  );
}
