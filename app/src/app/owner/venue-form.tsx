import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { refreshAll, repo, useProfile } from '@/data';
import { ALL_AMENITIES, DISTRICTS, type Amenity, type District, type Venue } from '@/domain/types';
import { errorKey, useDistrict, useT } from '@/i18n';
import type { Key } from '@/i18n/en';
import { Button, Card, Chip, Field, Loading, Notice, Screen, Section, ToggleRow } from '@/ui/kit';

export default function VenueFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: profile } = useProfile();
  const { data: existing, isLoading } = useQuery({
    queryKey: ['venue', id],
    queryFn: () => repo.getVenue(id!),
    enabled: !!id,
  });
  if (id && isLoading) return <Loading />;
  return <VenueForm key={existing?.id ?? 'new'} existing={existing} ownerPhone={profile?.phone ?? ''} />;
}

function VenueForm({ existing, ownerPhone }: { existing?: Venue; ownerPhone: string }) {
  const t = useT();
  const districtLabel = useDistrict();
  const id = existing?.id;
  const [name, setName] = useState(existing?.name ?? '');
  const [district, setDistrict] = useState<District>(existing?.district ?? 'Kentron');
  const [address, setAddress] = useState(existing?.address ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? ownerPhone);
  const [description, setDescription] = useState(existing?.description ?? '');
  const [amenities, setAmenities] = useState<Amenity[]>(existing?.amenities ?? []);
  const [autoConfirm, setAutoConfirm] = useState(existing?.autoConfirm ?? false);
  const [published, setPublished] = useState(existing?.published ?? true);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);

  const missing = (v: string) => (tried && !v.trim() ? t('err_required') : null);

  const save = async () => {
    setTried(true);
    if (!name.trim() || !address.trim() || !phone.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await repo.saveVenue({
        id,
        name: name.trim(),
        district,
        address: address.trim(),
        phone: phone.trim(),
        description: description.trim(),
        amenities,
        autoConfirm,
        published,
        lat: existing?.lat ?? null,
        lng: existing?.lng ?? null,
      });
      await refreshAll();
      router.back();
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
          {error ? <Notice text={t(error)} tone="bad" /> : null}
          <Button testID="save-venue" title={t('save')} onPress={save} loading={busy} />
        </>
      }>
      <Field testID="venue-name" label={t('name')} value={name} onChangeText={setName} error={missing(name)} />
      <Section title={t('district')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {DISTRICTS.map((d) => (
            <Chip key={d} label={districtLabel(d)} selected={district === d} onPress={() => setDistrict(d)} />
          ))}
        </View>
      </Section>
      <Field testID="venue-address" label={t('address')} hint={t('address_hint')} value={address} onChangeText={setAddress} error={missing(address)} />
      <Field label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={missing(phone)} />
      <Field label={t('description')} value={description} onChangeText={setDescription} multiline maxLength={400} />
      <Section title={t('amenities')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {ALL_AMENITIES.map((a) => {
            const on = amenities.includes(a);
            return (
              <Chip
                key={a}
                label={t(`amenity_${a}` as Key)}
                selected={on}
                onPress={() => setAmenities(on ? amenities.filter((x) => x !== a) : [...amenities, a])}
              />
            );
          })}
        </View>
      </Section>
      <Card>
        <ToggleRow label={t('auto_confirm')} hint={t('auto_confirm_hint')} value={autoConfirm} onChange={setAutoConfirm} />
        <ToggleRow label={t('published')} hint={t('published_hint')} value={published} onChange={setPublished} />
      </Card>
    </Screen>
  );
}
