/**
 * Start a Family Beacon (F7.7). The screen says who will see the ride, until when, and what they see, before anything starts.
 * Recipients come from the emergency contacts, or a number typed here (kept on the server only until the beacon ends).
 */
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, SectionHeader, SegmentedControl, TextField, blockedBy, useToast } from '@/design/components';
import { normalizeContactPhone } from '@/features/contacts/normalize';
import { useContacts } from '@/features/contacts/useContacts';
import { searchPlaces } from '@/features/events/geocode';
import type { Place } from '@/features/events/types';
import { bestKnownLocation } from '@/features/safety/incidentContext';
import { startBeacon } from './api';
import { beaconUrl, startMessage } from './messages';
import { sendFromMyPhone } from './share';
import { useBeacon } from './store';
import type { Destination, Recipient } from './types';

type Hours = '4' | '8' | '12' | '24';
export const MAX_RECIPIENTS = 5;

export function StartBeacon({ liveLinkReady = beaconUrl('x') !== null }: { liveLinkReady?: boolean }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const { contacts } = useContacts();
  const usable = useMemo(() => contacts.filter((c) => !c.deletedAt), [contacts]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [extras, setExtras] = useState<Recipient[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [dest, setDest] = useState<Destination | null>(null);
  const [hours, setHours] = useState<Hours>('12');
  const [busy, setBusy] = useState(false);
  const [opened] = useState(() => Date.now()); // when this form was opened; the "until" time is counted from it

  // search a place as you type, after a pause; an older answer never replaces a newer one
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchPlaces(q, bestKnownLocation()).then((r) => { if (!cancelled) setResults(r); }).catch(() => { if (!cancelled) setResults([]); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q]);

  const recipients: Recipient[] = [
    ...usable.filter((c) => picked.has(c.id)).map((c) => ({ name: c.name, phone: c.phoneE164 })),
    ...extras,
  ];
  const full = recipients.length >= MAX_RECIPIENTS;

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else if (recipients.length < MAX_RECIPIENTS) n.add(id); return n; });

  function addNumber() {
    const parsed = normalizeContactPhone(phone);
    if (!name.trim()) return setPhoneError(t('family.nameNeeded'));
    if (!parsed.ok) return setPhoneError(t('family.phoneInvalid'));
    if (full) return setPhoneError(t('family.tooMany', { max: MAX_RECIPIENTS }));
    setExtras((e) => [...e, { name: name.trim().slice(0, 40), phone: parsed.e164 }]);
    setName(''); setPhone(''); setPhoneError(null);
  }

  const until = new Date(opened + Number(hours) * 3600_000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const reason = !liveLinkReady ? t('family.noLink') : recipients.length === 0 ? t('family.pickSomeone') : null;

  async function start() {
    if (busy || reason) return;
    setBusy(true);
    try {
      const r = await startBeacon(dest, recipients, Number(hours));
      const startedAt = new Date().toISOString();
      useBeacon.getState().set({ id: r.id, token: r.token, destination: dest, recipients, startedAt, expiresAt: r.expiresAt });
      const url = beaconUrl(r.token);
      toast.show({ message: t('family.started'), tone: 'success' });
      if (url) await sendFromMyPhone(recipients, startMessage(dest, url));
    } catch {
      toast.show({ message: t('family.startFailed'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space[4] }} testID="start-beacon">
      <AppText variant="body" tone="text2">{t('family.intro')}</AppText>

      <SectionHeader title={t('family.who')} />
      {usable.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {usable.map((c) => <Chip key={c.id} testID={`family-contact-${c.id}`} label={c.name} selected={picked.has(c.id)} icon={picked.has(c.id) ? 'check' : 'add'} onPress={() => toggle(c.id)} />)}
        </View>
      )}
      {extras.map((e, i) => (
        <View key={`${e.phone}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="body">{e.name}</AppText>
          <Button label={t('family.remove')} variant="ghost" size="md" onPress={() => setExtras((x) => x.filter((_, j) => j !== i))} />
        </View>
      ))}
      <Card style={{ gap: space[3] }}>
        <AppText variant="label">{t('family.addNumber')}</AppText>
        <TextField testID="family-name" label={t('family.name')} value={name} onChangeText={setName} maxLength={40} />
        <TextField testID="family-phone" label={t('family.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={phoneError ?? undefined} helper={t('family.phoneHelp')} />
        <Button testID="family-add" label={t('family.add')} variant="secondary" size="md" icon="add" {...blockedBy(full ? t('family.tooMany', { max: MAX_RECIPIENTS }) : null)} onPress={addNumber} />
      </Card>

      <SectionHeader title={t('family.where')} />
      {dest ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="label" testID="family-dest">{dest.label}</AppText>
          <Button label={t('family.clear')} variant="ghost" size="md" onPress={() => { setDest(null); setQuery(''); setResults([]); }} />
        </View>
      ) : (
        <>
          <TextField testID="family-search" label={t('family.destination')} value={query} onChangeText={setQuery} helper={t('family.destinationHelp')} autoCorrect={false} />
          {q.length >= 2 && results.map((p) => (
            <Button key={`${p.lat},${p.lng}`} testID="family-result" label={p.label} variant="ghost" size="md" onPress={() => { setDest({ lat: p.lat, lng: p.lng, label: p.label.slice(0, 80) }); setResults([]); }} />
          ))}
        </>
      )}

      <SectionHeader title={t('family.howLong')} />
      <SegmentedControl<Hours> testID="family-hours" accessibilityLabel={t('family.howLong')} value={hours} onChange={setHours} options={(['4', '8', '12', '24'] as Hours[]).map((h) => ({ value: h, label: t('family.hours', { count: Number(h) }) }))} />

      <Card variant="raised" style={{ gap: space[1] }} testID="family-summary">
        <AppText variant="label">{recipients.length === 0 ? t('family.summaryNobody') : t('family.summary', { names: recipients.map((r) => r.name).join(', ') })}</AppText>
        <AppText variant="caption" tone="text2">{dest ? t('family.summaryUntilArrive', { where: dest.label, time: until }) : t('family.summaryUntil', { time: until })}</AppText>
        <AppText variant="caption" tone="text2">{t('family.summaryTheySee')}</AppText>
        <AppText variant="caption" tone="text2">{t('family.summaryNotSos')}</AppText>
      </Card>
      <Button testID="family-start" label={t('family.start')} icon="live" size="lg" fullWidth loading={busy} {...blockedBy(reason)} onPress={start} />
    </View>
  );
}
