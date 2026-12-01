/** Add a service (F6.3): type tiles → date → odometer → cost → workshop. Saving also sets how often to be reminded. */
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { bikeClass, defaultInterval, nextDue, SERVICE_TYPES, type ServiceType } from '@dom/engine/maintenance';
import { useTheme } from '@/design/theme';
import { AppText, Button, Chip, StatusPill, TextField, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { isoDay, parseDay } from '@/features/documents/expiry';
import { useBikes } from '@/features/garage/useBikes';
import { addRecord, fetchMaintenance, saveRule } from '@/features/maintenance/api';
import { scheduleDateReminders } from '@/features/maintenance/alerts';
import { buildStatuses } from '@/features/maintenance/status';
import { useMaintenance } from '@/features/maintenance/useMaintenance';
import { correctOdometer } from '@/features/maintenance/odometer';
import { useBikeOdometer } from '@/features/maintenance/useBikeOdometer';

const num = (s: string): number | null => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Number(s));

export default function AddService() {
  const { id, type: typeParam } = useLocalSearchParams<{ id: string; type?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { bikes } = useBikes();
  const bike = bikes.find((b) => b.id === id);
  const counted = useBikeOdometer(bike);
  const m = useMaintenance(bike?.id, counted);
  const [type, setType] = useState<ServiceType>(SERVICE_TYPES.includes(typeParam as ServiceType) ? (typeParam as ServiceType) : 'oil');
  const [date, setDate] = useState(isoDay(new Date()));
  const [odo, setOdo] = useState(bike ? String(Math.round(counted)) : '');
  const [cost, setCost] = useState('');
  const [workshop, setWorkshop] = useState('');
  const [intervalKm, setIntervalKm] = useState<string | null>(null); // null = not edited yet: show the saved one or the default
  const [intervalDays, setIntervalDays] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cls = bike ? bikeClass(bike.engineCc, bike.fuelType) : 'small';
  const saved = m.rules.find((r) => r.type === type);
  const dflt = defaultInterval(cls, type);
  const km = intervalKm ?? String(saved ? (saved.intervalKm ?? '') : (dflt?.intervalKm ?? ''));
  const days = intervalDays ?? String(saved ? (saved.intervalDays ?? '') : (dflt?.intervalDays ?? ''));

  const note = useMemo(() => {
    if (saved) return t('maintenance.add.intervalYours');
    if (!dflt) return t('maintenance.add.intervalNone');
    const p = { km: dflt.intervalKm?.toLocaleString(), days: dflt.intervalDays, cls: t(`maintenance.classes.${cls}`) };
    return dflt.intervalKm && dflt.intervalDays ? t('maintenance.add.intervalDefault', p) : dflt.intervalKm ? t('maintenance.add.intervalDefaultKm', p) : t('maintenance.add.intervalDefaultDays', p);
  }, [saved, dflt, cls, t]);

  if (!bike) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Header title={t('maintenance.add.title')} showBack /></SafeAreaView>;

  const badDate = !parseDay(date);
  const odoN = num(odo);

  const save = async () => {
    if (badDate) return setError(t('maintenance.add.badDate'));
    if (odoN == null || odoN < 0) return setError(t('maintenance.add.badNumber'));
    const costN = cost.trim() === '' ? null : num(cost);
    if (cost.trim() !== '' && (costN == null || costN < 0)) return setError(t('maintenance.add.badNumber'));
    setBusy(true);
    setError(null);
    try {
      const kmN = num(km);
      const daysN = num(days);
      if (date === isoDay(new Date())) correctOdometer(bike, odoN, counted); // typing a different reading today is a correction: counting restarts from it
      const record = await addRecord({ bikeId: bike.id, type, doneOn: date, odometerKm: odoN, costPkr: costN, workshop: workshop.trim() || null, note: null });
      let ruleToSet = null;
      if (kmN || daysN) ruleToSet = await saveRule({ bikeId: bike.id, type, intervalKm: kmN && kmN > 0 ? Math.round(kmN) : null, intervalDays: daysN && daysN > 0 ? Math.round(daysN) : null, baseKm: saved?.baseKm ?? odoN, baseDate: saved?.baseDate ?? date });
      const due = ruleToSet ? nextDue({ intervalKm: ruleToSet.intervalKm, intervalDays: ruleToSet.intervalDays, lastKm: record.odometerKm, lastDate: record.doneOn, odometerKm: Math.max(counted, odoN), today: isoDay(new Date()) }) : null;
      const name = t(`maintenance.types.${type}`).toLowerCase();
      toast.show({
        tone: 'success',
        message: due?.dueKm != null && due.dueDate ? t('maintenance.add.savedNextBoth', { type: name, km: Math.round(due.dueKm).toLocaleString(), date: due.dueDate })
          : due?.dueKm != null ? t('maintenance.add.savedNextKm', { type: name, km: Math.round(due.dueKm).toLocaleString() })
          : due?.dueDate ? t('maintenance.add.savedNextDate', { type: name, date: due.dueDate })
          : t('maintenance.add.saved'),
      });
      // date reminders follow the new due dates
      const fresh = await fetchMaintenance(bike.id);
      const label = bike.nickname || bike.model;
      await scheduleDateReminders(bike.id, buildStatuses(fresh.rules, fresh.records, Math.max(counted, odoN), isoDay(new Date())), (s) => ({ title: t('maintenance.notify.title', { type: t(`maintenance.types.${s.type}`) }), body: t('maintenance.notify.bodyDate', { type: t(`maintenance.types.${s.type}`), date: s.due.dueDate ?? '', bike: label }) }));
      router.back();
    } catch {
      setError(t('maintenance.add.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="add-service-screen">
      <Header title={t('maintenance.add.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        <AppText variant="label" tone="text2">{t('maintenance.add.type')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {SERVICE_TYPES.map((s) => (
            <Chip key={s} testID={`svc-type-${s}`} label={t(`maintenance.types.${s}`)} selected={type === s} onPress={() => { setType(s); setIntervalKm(null); setIntervalDays(null); }} />
          ))}
        </View>
        <TextField testID="svc-date" label={t('maintenance.add.date')} helper={t('maintenance.add.dateHint')} value={date} onChangeText={setDate} maxLength={10} error={badDate ? t('maintenance.add.badDate') : null} />
        <TextField testID="svc-odo" label={t('maintenance.add.odometer')} keyboardType="decimal-pad" value={odo} onChangeText={setOdo} maxLength={9} />
        <TextField testID="svc-cost" label={t('maintenance.add.cost')} keyboardType="number-pad" value={cost} onChangeText={setCost} maxLength={8} />
        <TextField testID="svc-workshop" label={t('maintenance.add.workshop')} value={workshop} onChangeText={setWorkshop} maxLength={80} />

        <AppText variant="label" tone="text2">{t('maintenance.add.remind')}</AppText>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}><TextField testID="svc-int-km" label={t('maintenance.add.everyKm')} keyboardType="number-pad" value={km} onChangeText={setIntervalKm} maxLength={6} /></View>
          <View style={{ flex: 1 }}><TextField testID="svc-int-days" label={t('maintenance.add.everyDays')} keyboardType="number-pad" value={days} onChangeText={setIntervalDays} maxLength={4} /></View>
        </View>
        <AppText variant="caption" tone="text2" testID="svc-interval-note">{note}</AppText>

        {error && <StatusPill testID="svc-error" tone="sos" icon="error" label={error} />}
        <Button testID="svc-save" label={t('maintenance.add.save')} size="lg" fullWidth loading={busy} onPress={() => void save()} />
      </ScrollView>
    </SafeAreaView>
  );
}
