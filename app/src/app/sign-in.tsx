import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { isDemo, queryClient, refreshAll, repo, useProfile } from '@/data';
import { DEMO_CODE } from '@/data/demo';
import { errorKey, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { Button, Field, Notice, Screen, Txt } from '@/ui/kit';

export default function SignIn() {
  const t = useT();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { data: profile } = useProfile();

  const [digits, setDigits] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<Key | null>(null);
  const [busy, setBusy] = useState(false);

  const step: 'phone' | 'code' | 'name' = profile ? 'name' : sentTo ? 'code' : 'phone';

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    if (next) router.replace(JSON.parse(next) as Href);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const sendCode = () =>
    run(async () => {
      const phone = `+374${digits.replace(/\D/g, '').replace(/^0/, '')}`;
      await repo.requestCode(phone);
      setSentTo(phone);
    });

  const verify = () =>
    run(async () => {
      const p = await repo.verifyCode(sentTo!, code.trim());
      queryClient.setQueryData(['profile'], p);
      await refreshAll();
      if (p.fullName) finish();
    });

  const saveName = () =>
    run(async () => {
      if (!name.trim()) {
        setError('err_required');
        return;
      }
      const p = await repo.updateProfile({ fullName: name.trim() });
      queryClient.setQueryData(['profile'], p);
      finish();
    });

  return (
    <Screen>
      {step === 'phone' ? (
        <>
          <Intro title={t('signin_title')} text={t('signin_text')} />
          <Field
            testID="phone"
            label={t('phone')}
            prefix="+374"
            value={digits}
            onChangeText={setDigits}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="91 234567"
            maxLength={12}
            autoFocus
            error={error ? t(error) : null}
            onSubmitEditing={sendCode}
          />
          <Button testID="send-code" title={t('send_code')} onPress={sendCode} loading={busy} />
        </>
      ) : step === 'code' ? (
        <>
          <Intro title={t('code_title')} text={t('code_text', { phone: sentTo! })} />
          {isDemo ? <Notice text={t('demo_code_hint', { code: DEMO_CODE })} tone="warn" /> : null}
          <Field
            testID="code"
            label={t('code')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            autoFocus
            error={error ? t(error) : null}
            onSubmitEditing={verify}
          />
          <Button testID="verify" title={t('verify')} onPress={verify} loading={busy} />
          <Button
            kind="ghost"
            title={t('change_number')}
            onPress={() => {
              setSentTo(null);
              setCode('');
              setError(null);
            }}
          />
        </>
      ) : (
        <>
          <Intro title={t('name_title')} text={t('name_text')} />
          <Field
            testID="name"
            label={t('full_name')}
            value={name}
            onChangeText={setName}
            autoComplete="name"
            autoCapitalize="words"
            autoFocus
            error={error ? t(error) : null}
            onSubmitEditing={saveName}
          />
          <Button testID="save-name" title={t('continue')} onPress={saveName} loading={busy} />
        </>
      )}
    </Screen>
  );
}

function Intro({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ gap: Space.sm }}>
      <Txt v="title" accessibilityRole="header">
        {title}
      </Txt>
      <Txt tone="muted">{text}</Txt>
    </View>
  );
}
