/** Maintenance (F6.3): what is due, in words; add a service; history with undo. */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { bikeClass, defaultInterval, SERVICE_TYPES } from '@dom/engine/maintenance';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { isoDay } from '@/features/documents/expiry';
import { useBikes } from '@/features/garage/useBikes';
import { deleteRecord, restoreRecord, saveRule, type ServiceRecord } from '@/features/maintenance/api';
import { statusText, usedFraction } from '@/features/maintenance/status';
import { useMaintenance } from '@/features/maintenance/useMaintenance';
import { useBikeOdometer } from '@/features/maintenance/useBikeOdometer';

const TONE = { ok: 'ok', soon: 'caution', due: 'sos', overdue: 'sos' } as const;
const ICON = { ok: 'check', soon: 'clock', due: 'alert', overdue: 'alert' } as const;

export default function MaintenanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const toast = useToast();
  const { bikes } = useBikes();
  const bike = bikes.find((b) => b.id === id);
  const odo = useBikeOdometer(bike);
  const m = useMaintenance(bike?.id, odo);
  const [busy, setBusy] = useState(false);
  const today = isoDay(new Date());

  if (!bike) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
        <Header title={t('maintenance.title')} showBack />
        <AppText variant="body" tone="text2" style={{ padding: 16 }}>{t('garage.bikeNotFound')}</AppText>
      </SafeAreaView>
    );
  }

  const cls = bikeClass(bike.engineCc, bike.fuelType);
  const setup = async () => {
    setBusy(true);
    try {
      for (const type of SERVICE_TYPES) {
        const d = defaultInterval(cls, type);
        if (d) await saveRule({ bikeId: bike.id, type, intervalKm: d.intervalKm, intervalDays: d.intervalDays, baseKm: odo, baseDate: today });
      }
      m.reload();
    } catch {
      toast.show({ message: t('maintenance.add.saveFailed'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: ServiceRecord) => {
    try {
      await deleteRecord(r.id);
      m.reload();
      toast.showUndo(t('maintenance.deleted'), () => void restoreRecord(r).then(() => { m.reload(); toast.show({ message: t('maintenance.restored'), tone: 'success' }); }));
    } catch {
      toast.show({ message: t('maintenance.add.saveFailed'), tone: 'error' });
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="maintenance-screen">
      <Header title={`${t('maintenance.title')} · ${bike.nickname || bike.model}`} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }}>
        <AppText variant="caption" tone="text2" testID="maint-odometer">{t('maintenance.odometer', { km: Math.round(odo).toLocaleString() })}</AppText>
        <Button testID="maint-add" label={t('maintenance.addService')} icon="add" size="lg" fullWidth onPress={() => router.push({ pathname: '/garage/service/[id]', params: { id: bike.id } })} />

        {m.error && <StatusPill testID="maint-error" tone="caution" icon="offline" label={t('maintenance.add.saveFailed')} />}

        {!m.loading && m.statuses.length === 0 && (
          <Card testID="maint-empty" style={{ gap: space[2] }}>
            <AppText variant="h2">{t('maintenance.emptyTitle')}</AppText>
            <AppText variant="body" tone="text2">{t('maintenance.emptyBody')}</AppText>
            <Button testID="maint-setup" label={t('maintenance.setup')} variant="secondary" loading={busy} onPress={() => void setup()} />
            <AppText variant="caption" tone="text3">{t('maintenance.defaultsNote')}</AppText>
          </Card>
        )}

        {m.statuses.map((s) => {
          const text = statusText(s.due);
          const label = t(text.key, text.params);
          const frac = usedFraction(s, odo, today);
          return (
            <Card key={s.type} testID={`maint-status-${s.type}`} style={{ gap: space[2] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] }}>
                <AppText variant="h2" style={{ flex: 1 }}>{t(`maintenance.types.${s.type}`)}</AppText>
                <StatusPill tone={TONE[s.due.status]} icon={ICON[s.due.status]} label={label} testID={`maint-pill-${s.type}`} />
              </View>
              <View accessible={false} style={{ height: 8, borderRadius: radius.sm, backgroundColor: c.surface3, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(frac * 100)}%`, height: 8, backgroundColor: s.due.status === 'ok' ? c.ok : s.due.status === 'soon' ? c.caution : c.sos }} />
              </View>
              <AppText variant="caption" tone="text3">
                {s.lastFrom === 'record' ? t('maintenance.lastDone', { date: s.lastDate, km: Math.round(s.lastKm).toLocaleString() }) : t('maintenance.sinceSetup')}
              </AppText>
              <Button testID={`maint-log-${s.type}`} label={t('maintenance.addService')} variant="ghost" onPress={() => router.push({ pathname: '/garage/service/[id]', params: { id: bike.id, type: s.type } })} />
            </Card>
          );
        })}

        <Button testID="maint-fuel" label={t('maintenance.fuelLog')} variant="secondary" fullWidth onPress={() => router.push({ pathname: '/garage/fuel/[id]', params: { id: bike.id } })} />

        <AppText variant="label" tone="text2">{t('maintenance.timeline')}</AppText>
        {m.records.length === 0 ? (
          <AppText variant="caption" tone="text3" testID="maint-no-history">{t('maintenance.noHistory')}</AppText>
        ) : (
          m.records.map((r) => (
            <View key={r.id} testID={`maint-record-${r.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <AppText variant="body" style={{ flex: 1 }}>
                {t('maintenance.record', { type: t(`maintenance.types.${r.type}`), date: r.doneOn, km: Math.round(r.odometerKm).toLocaleString() })}
                {r.costPkr != null ? ` · ${t('maintenance.cost', { n: r.costPkr.toLocaleString() })}` : ''}
              </AppText>
              <Button testID={`maint-delete-${r.id}`} label={t('documents.delete')} variant="ghost" onPress={() => void remove(r)} />
            </View>
          ))
        )}
        <AppText variant="caption" tone="text3" testID="maint-privacy">{t('maintenance.privacy')}</AppText>
        <AppText variant="caption" tone="text3" testID="maint-odo-sync">{t('maintenance.odometerSync')}</AppText>
      </ScrollView>
    </SafeAreaView>
  );
}
