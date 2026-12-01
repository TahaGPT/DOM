/** Dues for one bike (F6.6): token tax, e-challans, licence, and links to the OFFICIAL sites. Entered by the rider, kept on this phone. */
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill, TextField, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useBikes } from '@/features/garage/useBikes';
import { ExpiryChip } from '@/features/documents/DocumentCard';
import { listDocs } from '@/features/documents/documentsStore';
import { expiryOf, isoDay, parseDay } from '@/features/documents/expiry';
import { rescheduleReminders } from '@/features/documents/reminders';
import { PORTALS, REGIONS_WITHOUT_LINKS } from '@/features/dues/officialPortals';
import { addChallan, getDues, removeChallan, restoreChallan, setChallanPaid, setReminderIds, setTokenPaidUntil } from '@/features/dues/store';
import { unpaid, unpaidTotal } from '@/features/dues/summary';

export default function DuesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { bikes } = useBikes();
  const bike = bikes.find((b) => b.id === id);
  const label = bike ? bike.nickname || `${bike.make} ${bike.model}` : '';
  const [dues, setDues] = useState(() => getDues(id ?? '', ''));
  const [token, setToken] = useState(() => getDues(id ?? '', '').tokenPaidUntil ?? '');
  const [num, setNum] = useState('');
  const [amount, setAmount] = useState('');
  const [cDate, setCDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const today = isoDay(new Date());
  const name = label || dues.bikeLabel;
  const licence = listDocs().find((d) => d.type === 'licence');

  const saveToken = async () => {
    if (token !== '' && !parseDay(token)) return setError(t('dues.badDate'));
    setError(null);
    const d = setTokenPaidUntil(id!, name, token || null);
    const ids = await rescheduleReminders(d.reminderIds, d.tokenPaidUntil, (n) => ({ title: t('dues.reminder.title', { bike: name }), body: t(`dues.reminder.body${n}`, { renew: t('documents.renew.tokenTax') }) }));
    setReminderIds(id!, ids);
    setDues(getDues(id!, name));
    toast.show({ message: t('dues.tokenSaved'), tone: 'success' });
  };

  const add = () => {
    if (num.trim() === '') return setError(t('dues.badNumber'));
    const amt = amount.trim() === '' ? null : Number(amount);
    if (amt != null && (Number.isNaN(amt) || amt < 0)) return setError(t('dues.badAmount'));
    if (cDate !== '' && !parseDay(cDate)) return setError(t('dues.badDate'));
    setError(null);
    addChallan(id!, name, { number: num, amountPkr: amt, date: cDate || null });
    setNum('');
    setAmount('');
    setCDate('');
    setDues(getDues(id!, name));
  };

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      toast.show({ message: t('dues.openFailed'), tone: 'error' });
    }
  };

  const un = unpaid(dues);
  const line = (n: string, amt: number | null, date: string | null) =>
    amt != null && date ? t('dues.challanLine', { number: n, amount: amt.toLocaleString(), date }) : date ? t('dues.challanLineNoAmount', { number: n, date }) : t('dues.challanLineBare', { number: n });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="dues-screen">
      <Header title={`${t('dues.title')}${name ? ` · ${name}` : ''}`} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: space[2] }}>
          <AppText variant="h2">{t('dues.token')}</AppText>
          <ExpiryChip testID="dues-token-chip" expiry={expiryOf(dues.tokenPaidUntil)} />
          <TextField testID="dues-token" label={t('dues.tokenPaidUntil')} helper={t('dues.tokenHint')} value={token} onChangeText={setToken} maxLength={10} />
          <Button testID="dues-token-save" label={t('dues.tokenSave')} variant="secondary" onPress={() => void saveToken()} />
          <AppText variant="caption" tone="text3" testID="dues-entered-by">
            {dues.tokenUpdatedAt ? t('dues.enteredBy', { date: new Date(dues.tokenUpdatedAt).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) }) : t('dues.enteredByNever')}
          </AppText>
        </Card>

        <Card style={{ gap: space[2] }}>
          <AppText variant="h2">{t('dues.challans')}</AppText>
          <AppText variant="body" tone="text2" testID="dues-challan-summary">
            {dues.challans.length === 0 ? t('dues.noChallans') : un.length === 0 ? t('dues.allPaid') : t('dues.unpaidSummary', { count: un.length, total: unpaidTotal(dues).toLocaleString() })}
          </AppText>
          {[...dues.challans].sort((a, b) => Number(a.paid) - Number(b.paid)).map((ch) => (
            <View key={ch.id} testID={`challan-${ch.id}`} style={{ gap: space[1] }}>
              <AppText variant="body">{line(ch.number, ch.amountPkr, ch.date)}</AppText>
              {ch.paid && <AppText variant="caption" tone="text3">{t('dues.paidOn', { date: ch.paidOn ?? '' })}</AppText>}
              <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
                <Button testID={`challan-paid-${ch.id}`} label={ch.paid ? t('dues.markUnpaid') : t('dues.markPaid')} variant="secondary" onPress={() => { setChallanPaid(id!, ch.id, !ch.paid, today); setDues(getDues(id!, name)); }} />
                <Button
                  testID={`challan-delete-${ch.id}`}
                  label={t('documents.delete')}
                  variant="ghost"
                  onPress={() => {
                    const gone = removeChallan(id!, ch.id);
                    setDues(getDues(id!, name));
                    if (gone) toast.showUndo(t('dues.deleted'), () => { restoreChallan(id!, gone); setDues(getDues(id!, name)); });
                  }}
                />
              </View>
            </View>
          ))}
          <TextField testID="challan-number" label={t('dues.challanNumber')} value={num} onChangeText={setNum} maxLength={40} autoCapitalize="characters" />
          <TextField testID="challan-amount" label={t('dues.challanAmount')} keyboardType="number-pad" value={amount} onChangeText={setAmount} maxLength={8} />
          <TextField testID="challan-date" label={t('dues.challanDate')} helper={t('dues.tokenHint')} value={cDate} onChangeText={setCDate} maxLength={10} />
          <Button testID="challan-add" label={t('dues.challanAdd')} variant="secondary" onPress={add} />
        </Card>

        <Card style={{ gap: space[2] }}>
          <AppText variant="h2">{t('dues.licence')}</AppText>
          {licence ? <ExpiryChip testID="dues-licence-chip" expiry={expiryOf(licence.expiryDate)} /> : <AppText variant="body" tone="text2">{t('dues.licenceNone')}</AppText>}
          <Button testID="dues-open-papers" label={t('dues.openPapers')} variant="secondary" onPress={() => router.push('/papers')} />
        </Card>

        {error && <StatusPill testID="dues-error" tone="sos" icon="error" label={error} />}

        <Card style={{ gap: space[2] }}>
          <AppText variant="h2">{t('dues.official')}</AppText>
          <AppText variant="caption" tone="text2">{t('dues.officialNote')}</AppText>
          {PORTALS.map((p) => (
            <View key={p.id} style={{ gap: space[1] }}>
              <Button testID={`portal-${p.id}`} label={t(`dues.portals.${p.id}`)} variant="secondary" fullWidth onPress={() => void open(p.url)} />
              <AppText variant="caption" tone="text3">{`${t('dues.needsInternet')} · ${t('dues.reviewed', { date: p.reviewed })}`}</AppText>
            </View>
          ))}
          <AppText variant="caption" tone="text2" testID="dues-no-links">{t('dues.noLinksYet', { regions: REGIONS_WITHOUT_LINKS.map((r) => t(`dues.regions.${r}`)).join(', ') })}</AppText>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
