/**
 * SOS dispatch status screen (F3.2):
 *   - Header: "Help is being requested" (never claims emergency dispatch)
 *   - Action checklist with Realtime updates on `incident_actions`
 *   - Offline banner if native SMS composer fallback was used
 *   - Nearest hospitals list with Call button
 *   - Footer: "I'm safe" resolve, Call emergency number, Share location again
 */
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Divider, Icon, useToast, type IconName } from '@/design/components';
import { useTheme } from '@/design/theme';
import { emergencyNumber, liveTrackUrl } from '@/lib/env';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  fetchNearestHospitals,
  type DispatchActionStatus,
  type IncidentActionItem,
  type NearestHospital,
} from './dispatch';
import { resolveEmergencyNumber } from './emergencyNumber';
import { useIncidentStore } from './incidentStore';
import { buildMapLink } from './messages';
import { SharingPill } from './SharingPill';

export type StatusScreenProps = {
  incidentId: string;
  onResolved?: () => void;
};

function statusIcon(status: DispatchActionStatus): IconName {
  if (status === 'delivered' || status === 'active' || status === 'composer_opened') return 'check';
  if (status === 'failed') return 'error';
  return 'alert';
}

function formatTimeHHMM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function StatusScreen({ incidentId, onResolved }: StatusScreenProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const active = useIncidentStore((s) => s.active);
  const markSafe = useIncidentStore((s) => s.markSafe);
  const setActions = useIncidentStore((s) => s.setActions);

  const [hospitals, setHospitals] = useState<NearestHospital[]>([]);
  const [resolving, setResolving] = useState(false);

  const emerg = emergencyNumber('rescue');
  const actions = active?.id === incidentId ? active.actions : [];
  const offlineFallback = active?.id === incidentId ? active.offlineFallbackOpened : false;
  const lat = active?.id === incidentId ? active.lat : null;
  const lng = active?.id === incidentId ? active.lng : null;
  const liveTrackToken = active?.id === incidentId ? active.liveTrackToken : null;
  const isResolved = active?.id === incidentId && active.phase === 'resolved';
  const hasGroup = Boolean(active?.id === incidentId && active.eventId);
  const serverReached = active?.id === incidentId ? active.serverReached !== false : true;
  const resolvePending = active?.id === incidentId ? Boolean(active.resolvePending) : false;
  const phase = active?.id === incidentId ? active.phase : null;
  const resolvedEmerg = resolveEmergencyNumber({ location: { lat, lng } });

  useEffect(() => {
    let mounted = true;
    void fetchNearestHospitals(lat, lng).then((rows) => {
      if (mounted) setHospitals(rows);
    });
    return () => {
      mounted = false;
    };
  }, [lat, lng]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !incidentId) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`incident_actions:${incidentId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'incident_actions',
          filter: `incident_id=eq.${incidentId}`,
        },
        () => {
          void sb
            .from('incident_actions')
            .select('id, incident_id, kind, target_label, status, detail, created_at')
            .eq('incident_id', incidentId)
            .order('created_at', { ascending: true })
            .then(({ data }) => {
              if (!data) return;
              const mapped: IncidentActionItem[] = (
                data as {
                  id: string;
                  incident_id: string;
                  kind: IncidentActionItem['kind'];
                  target_label: string;
                  status: DispatchActionStatus;
                  detail?: string | null;
                  created_at: string;
                }[]
              ).map((r) => ({
                id: r.id,
                incidentId: r.incident_id,
                kind: r.kind,
                targetLabel: r.target_label,
                status: r.status,
                detail: r.detail ?? null,
                createdAt: r.created_at,
              }));
              setActions(mapped);
            });
        },
      )
      .subscribe();

    return () => {
      void sb.removeChannel(channel);
    };
  }, [incidentId, setActions]);

  const handleMarkSafe = async () => {
    setResolving(true);
    await markSafe();
    setResolving(false);
    toast.show({ message: t('sos.status.safeToast'), tone: 'success' });
    onResolved?.();
  };

  const handleCallEmergency = () => {
    if (!emerg.number) {
      toast.show({ message: t('sos.status.noTestNumber'), tone: 'info' });
      return;
    }
    void Linking.openURL(`tel:${emerg.number}`);
  };

  const handleShareLocation = () => {
    const link = (liveTrackToken && liveTrackUrl(liveTrackToken)) || buildMapLink(lat, lng);
    void Share.share({
      message: t('sos.status.shareMessage', { link }),
    });
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.bg }}
      edges={['top', 'bottom']}
      testID="sos-status-screen"
    >
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <View style={[styles.banner, { backgroundColor: c.sos }]}>
          {/* white on SOS red (5.4:1); black on red was ~4:1 and failed AA for the caption */}
          <Icon name="sos" size={24} color={c.onSos} />
          <View style={{ flex: 1 }}>
            <AppText variant="h1" tone="onSos" testID="sos-status-header">
              {t('sos.status.header')}
            </AppText>
            <AppText variant="caption" tone="onSos">
              {t('sos.status.subheader')}
            </AppText>
          </View>
        </View>

        {liveTrackToken && !isResolved ? (
          <SharingPill
            contactCount={actions.filter((a) => a.kind === 'sms' || a.kind === 'sms_native').length}
            hasGroup={hasGroup}
            onStop={() => void handleMarkSafe()}
          />
        ) : null}

        {resolvedEmerg.motorwayName ? (
          <Card testID="sos-motorway-notice">
            <View style={{ gap: space[2] }}>
              <AppText variant="body">
                {t('sos.status.motorwayNotice', { name: resolvedEmerg.motorwayName })}
              </AppText>
              <Button
                testID="sos-call-1122-instead"
                label={t('sos.status.call1122Instead')}
                variant="secondary"
                onPress={() => {
                  const num = emerg.isTest ? emerg.number : '1122';
                  if (num) void Linking.openURL(`tel:${num}`);
                }}
              />
            </View>
          </Card>
        ) : null}

        {phase === 'dispatched' && !serverReached ? (
          <Card testID="sos-server-unreached">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Icon name="alert" size={20} color={c.cautionInk} />
              <AppText variant="body" style={{ flex: 1 }}>
                {t('sos.status.serverNotReached')}
              </AppText>
            </View>
          </Card>
        ) : null}

        {resolvePending ? (
          <Card testID="sos-resolve-pending">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Icon name="offline" size={20} color={c.cautionInk} />
              <AppText variant="body" style={{ flex: 1 }}>
                {t('sos.status.resolvePending')}
              </AppText>
            </View>
          </Card>
        ) : null}

        {offlineFallback ? (
          <Card testID="sos-offline-banner">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Icon name="offline" size={20} color={c.cautionInk} />
              <AppText variant="body" style={{ flex: 1 }}>
                {t('sos.status.offlineBanner')}
              </AppText>
            </View>
          </Card>
        ) : null}

        <Card>
          <View style={{ gap: space[3] }}>
            <AppText variant="h2">{t('sos.status.actionsTitle')}</AppText>
            {actions.length === 0 ? (
              <AppText variant="body" tone="text2" testID="sos-actions-pending">
                {t('sos.status.dispatching')}
              </AppText>
            ) : (
              actions.map((act, idx) => (
                <View key={act.id}>
                  {idx > 0 ? <Divider /> : null}
                  <View
                    testID={`sos-action-${act.kind}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: space[2],
                      gap: space[2],
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flex: 1 }}>
                      <Icon
                        name={statusIcon(act.status)}
                        size={18}
                        color={act.status === 'failed' ? c.sosInk : act.status === 'sending' ? c.cautionInk : c.okInk}
                      />
                      <View style={{ flex: 1 }}>
                        <AppText variant="body">{act.targetLabel}</AppText>
                        <AppText variant="caption" tone="text2">
                          {t(`sos.status.actionState.${act.status}`)}
                        </AppText>
                      </View>
                    </View>
                    <AppText variant="caption" tone="text3">
                      {formatTimeHHMM(act.createdAt)}
                    </AppText>
                  </View>
                </View>
              ))
            )}
          </View>
        </Card>

        <Card>
          <View style={{ gap: space[2] }}>
            <AppText variant="h2">{t('sos.status.hospitalsTitle')}</AppText>
            {hospitals.length === 0 ? (
              <AppText variant="caption" tone="text2">
                {t('sos.status.noHospitals')}
              </AppText>
            ) : (
              hospitals.map((h) => (
                <View
                  key={h.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: space[1],
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="body">{h.name}</AppText>
                    <AppText variant="caption" tone="text2">
                      {h.distanceM >= 1000
                        ? `${(h.distanceM / 1000).toFixed(1)} km`
                        : `${h.distanceM} m`}
                    </AppText>
                  </View>
                  {h.phone ? (
                    <Button
                      label={t('sos.status.call')}
                      variant="secondary"
                      onPress={() => void Linking.openURL(`tel:${h.phone}`)}
                    />
                  ) : null}
                </View>
              ))
            )}
          </View>
        </Card>

        <View style={{ gap: space[3] }}>
          <Button
            testID="sos-make-visible"
            label={t('beacon.makeMeVisible')}
            variant="secondary"
            fullWidth
            onPress={() => router.push('/sos/beacon' as never)}
          />
          <Button
            testID="sos-im-safe"
            label={t('sos.status.imSafe')}
            variant="primary"
            fullWidth
            loading={resolving}
            onPress={() => void handleMarkSafe()}
          />
          <Button
            testID="sos-call-emergency"
            label={
              emerg.isTest
                ? t('sos.status.callEmergencyTest', { number: emerg.number ?? 'TEST' })
                : t('sos.status.callEmergency', { number: emerg.number ?? '1122' })
            }
            variant="danger"
            fullWidth
            onPress={handleCallEmergency}
          />
          <Button
            testID="sos-share-again"
            label={t('sos.status.shareAgain')}
            variant="secondary"
            fullWidth
            onPress={handleShareLocation}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
  },
});

