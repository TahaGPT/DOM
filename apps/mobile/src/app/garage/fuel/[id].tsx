/** Fuel log (F6.3): litres, cost, odometer; km per litre from full-tank to full-tank fills. */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { kmPerLitre } from '@dom/engine/maintenance';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill, SwitchRow, TextField, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { isoDay } from '@/features/documents/expiry';
import { useBikes } from '@/features/garage/useBikes';
import { addFill, deleteFill } from '@/features/maintenance/api';
import { useMaintenance } from '@/features/maintenance/useMaintenance';
import { correctOdometer } from '@/features/maintenance/odometer';
import { useBikeOdometer } from '@/features/maintenance/useBikeOdometer';

const num = (s: string): number | null => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Number(s));

export default function FuelLog() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { bikes } = useBikes();
  const bike = bikes.find((b) => b.id === id);
  const counted = useBikeOdometer(bike);
  const m = useMaintenance(bike?.id, counted);
  const fills = m.fills;
  const load = m.reload;
  const [litres, setLitres] = useState('');
  const [cost, setCost] = useState('');
  const [odo, setOdo] = useState(bike ? String(Math.round(counted)) : '');
  const [full, setFull] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const kmpl = kmPerLitre(fills);

  const add = async () => {
    const l = num(litres);
    const o = num(odo);
    const costN = cost.trim() === '' ? null : num(cost);
    if (!bike || l == null || l <= 0 || o == null || o < 0 || (cost.trim() !== '' && costN == null)) return setError(t('maintenance.fuel.badNumber'));
    setBusy(true);
    setError(null);
    try {
      correctOdometer(bike, o, counted);
      await addFill({ bikeId: bike.id, filledOn: isoDay(new Date()), litres: l, costPkr: costN, odometerKm: o, fullTank: full });
      setLitres('');
      setCost('');
      toast.show({ message: t('maintenance.fuel.saved'), tone: 'success' });
      load();
    } catch {
      setError(t('maintenance.add.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="fuel-screen">
      <Header title={t('maintenance.fuel.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        <Card variant="glow">
          <AppText variant="h2" testID="fuel-kmpl">{kmpl != null ? t('maintenance.fuel.kmpl', { n: kmpl }) : t('maintenance.fuel.kmplNone')}</AppText>
        </Card>
        <TextField testID="fuel-litres" label={t('maintenance.fuel.litres')} keyboardType="decimal-pad" value={litres} onChangeText={setLitres} maxLength={6} />
        <TextField testID="fuel-cost" label={t('maintenance.fuel.cost')} keyboardType="number-pad" value={cost} onChangeText={setCost} maxLength={7} />
        <TextField testID="fuel-odo" label={t('maintenance.fuel.odometer')} keyboardType="decimal-pad" value={odo} onChangeText={setOdo} maxLength={9} />
        <SwitchRow testID="fuel-full" label={t('maintenance.fuel.full')} description={t('maintenance.fuel.fullHint')} value={full} onChange={setFull} />
        {error && <StatusPill testID="fuel-error" tone="sos" icon="error" label={error} />}
        <Button testID="fuel-save" label={t('maintenance.fuel.add')} size="lg" fullWidth loading={busy} onPress={() => void add()} />

        <AppText variant="label" tone="text2">{t('maintenance.fuel.history')}</AppText>
        {fills.map((f) => (
          <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }} testID={`fill-${f.id}`}>
            <AppText variant="body" style={{ flex: 1 }}>
              {t('maintenance.fuel.entry', { date: f.filledOn, litres: f.litres, km: Math.round(f.odometerKm).toLocaleString() })}
              {f.fullTank ? '' : ` · ${t('maintenance.fuel.partial')}`}
            </AppText>
            <Button label={t('maintenance.fuel.delete')} variant="ghost" onPress={() => void deleteFill(f.id).then(load)} />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
