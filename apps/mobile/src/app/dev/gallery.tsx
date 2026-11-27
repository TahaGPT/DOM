/**
 * Component Gallery (F0.3) — development builds only (redirects home in prod).
 * Every component in every state, with live toggles for theme (dark / Sun / auto), a text-size preview (1–2×) and
 * right-to-left layout, plus a contrast readout computed from the SAME pair list the token tests use.
 * Used for visual QA on a real phone, for D4's "consistent states" review, and by RG-02.
 */
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { evaluatePairs } from '@dom/tokens';
import { IS_PROD } from '@/lib/env';
import { useTheme, type ThemePreference } from '@/design/theme';
import {
  AppText, Avatar, Badge, Button, Card, Chip, Dialog, Divider, EmptyState, ErrorState, HoldButton, HudNumber, IconButton,
  ListItem, OfflineBanner, SectionHeader, SegmentedControl, Sheet, Skeleton, SosButton, StatusPill, SwitchRow, TextField, useToast,
} from '@/design/components';

export default function Gallery() {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const [scale, setScale] = useState<'1' | '1.5' | '2'>('1');
  const [rtl, setRtl] = useState(false);
  const [phone, setPhone] = useState('12345');
  const [rideTitle, setRideTitle] = useState('');
  const [pace, setPace] = useState<'chill' | 'steady' | 'spirited'>('steady');
  const [crash, setCrash] = useState(true);
  const [chips, setChips] = useState<Record<string, boolean>>({ fuel: true });
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);

  if (IS_PROD) return <Redirect href="/" />;

  const s = Number(scale);
  const pairs = evaluatePairs(theme.name);
  const failing = pairs.filter((p) => !p.pass).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} testID="gallery">
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={[styles.content, { direction: rtl ? 'rtl' : 'ltr' }]}>
        <AppText variant="h1" accessibilityRole="header" previewScale={s}>
          {t('gallery.title')}
        </AppText>
        <AppText variant="caption" tone="text2" previewScale={s}>
          {t('gallery.intro')}
        </AppText>

        <SectionHeader title={t('gallery.theme')} />
        <SegmentedControl<ThemePreference>
          testID="theme-toggle"
          accessibilityLabel={t('gallery.theme')}
          value={theme.preference}
          onChange={theme.setPreference}
          options={[
            { value: 'dark', label: t('gallery.dark') },
            { value: 'sun', label: t('gallery.sun') },
            { value: 'auto', label: t('gallery.auto') },
          ]}
        />
        <AppText variant="label" tone="text2">
          {t('gallery.textSize')}
        </AppText>
        <SegmentedControl
          testID="scale-toggle"
          accessibilityLabel={t('gallery.textSize')}
          value={scale}
          onChange={setScale}
          options={[{ value: '1', label: '1×' }, { value: '1.5', label: '1.5×' }, { value: '2', label: '2×' }]}
        />
        <SwitchRow testID="rtl-toggle" label={t('gallery.rtl')} value={rtl} onChange={setRtl} />

        <SectionHeader title={t('gallery.contrast')} />
        <StatusPill
          testID="contrast-summary"
          tone={failing ? 'sos' : 'ok'}
          icon={failing ? 'error' : 'check'}
          label={failing ? t('gallery.contrastFail', { n: failing }) : t('gallery.contrastPass', { n: pairs.length })}
        />

        <SectionHeader title={t('gallery.buttons')} />
        <Button testID="btn-primary" label={t('gallery.primary')} icon="bike" onPress={() => toast.show({ message: t('gallery.toastMsg'), tone: 'success' })} />
        <Button label={t('gallery.secondary')} variant="secondary" onPress={() => {}} />
        <Button label={t('gallery.ghost')} variant="ghost" onPress={() => {}} />
        <Button label={t('gallery.danger')} variant="danger" onPress={() => setDialog(true)} />
        <Button label={t('gallery.loadingBtn')} loading onPress={() => {}} />
        <Button testID="btn-disabled" label={t('gallery.disabled')} disabled disabledReason={t('gallery.disabledReason')} onPress={() => {}} />
        <Button label={t('gallery.ride')} size="ride" icon="convoy" onPress={() => {}} />
        <View style={styles.row}>
          <View>
            <IconButton icon="info" accessibilityLabel={t('gallery.iconButton')} onPress={() => {}} badge={<Badge count={3} accessibilityLabel="3" />} />
          </View>
          <SosButton variant="pill" testID="sos-pill" onPress={() => toast.show({ message: t('gallery.sosPill') })} />
        </View>
        <View style={[styles.row, { gap: 40, paddingVertical: 16 }]}>
          <HoldButton
            testID="hold"
            label={t('gallery.hold')}
            tone="brand"
            durationMs={2000}
            onComplete={() => toast.show({ message: t('gallery.holdDone'), tone: 'success' })}
            onCancel={() => toast.show({ message: t('gallery.holdCancelled') })}
          />
          <SosButton variant="ride" testID="sos-ride" onHoldComplete={() => toast.show({ message: t('gallery.statusSos'), tone: 'error' })} />
        </View>

        <SectionHeader title={t('gallery.chips')} />
        <View style={styles.wrap}>
          {(['fuel', 'mechanic', 'tyre', 'ev'] as const).map((k) => (
            <Chip key={k} testID={`chip-${k}`} label={t(`gallery.${k}`)} icon={k} selected={!!chips[k]} onPress={() => setChips((c) => ({ ...c, [k]: !c[k] }))} />
          ))}
        </View>
        <View style={styles.wrap}>
          <StatusPill tone="ok" icon="check" label={t('gallery.statusOk')} />
          <StatusPill tone="caution" icon="alert" label={t('gallery.statusCaution')} />
          <StatusPill tone="sos" icon="sos" label={t('gallery.statusSos')} />
          <StatusPill tone="info" icon="info" label={t('gallery.statusInfo')} />
          <StatusPill tone="neutral" icon="info" label={t('gallery.statusNeutral')} />
          <StatusPill tone="live" icon="live" label={t('gallery.statusLive')} />
        </View>

        <SectionHeader title={t('gallery.inputs')} />
        <TextField testID="field-phone" label={t('gallery.phoneLabel')} keyboardType="phone-pad" value={phone} onChangeText={setPhone} error={/^3\d{9}$/.test(phone) ? null : t('gallery.phoneError')} />
        <TextField label={t('gallery.titleLabel')} helper={t('gallery.phoneHelper')} value={rideTitle} onChangeText={setRideTitle} maxLength={60} />
        <AppText variant="label" tone="text2">
          {t('gallery.pace')}
        </AppText>
        <SegmentedControl
          accessibilityLabel={t('gallery.pace')}
          value={pace}
          onChange={setPace}
          options={[{ value: 'chill', label: t('gallery.chill') }, { value: 'steady', label: t('gallery.steady') }, { value: 'spirited', label: t('gallery.spirited') }]}
        />
        <SwitchRow label={t('gallery.switchLabel')} description={t('gallery.switchDesc')} value={crash} onChange={setCrash} />

        <SectionHeader title={t('gallery.surfaces')} />
        <Card variant="glow">
          <AppText variant="h2" previewScale={s}>{t('gallery.cardTitle')}</AppText>
          <AppText variant="body" tone="text2" previewScale={s}>{t('gallery.cardBody')}</AppText>
        </Card>
        <Card variant="raised">
          <ListItem left={<Avatar name="Hamza Ali" />} title={t('gallery.listTitle')} subtitle={t('gallery.listSub')} onPress={() => {}} />
          <Divider />
          <ListItem left={<Avatar name="Sara Khan" />} title={t('gallery.cardTitle')} subtitle={t('gallery.cardBody')} onPress={() => {}} />
        </Card>

        <SectionHeader title={t('gallery.overlays')} />
        <Button label={t('gallery.openSheet')} variant="secondary" onPress={() => setSheet(true)} />
        <Button label={t('gallery.openDialog')} variant="secondary" onPress={() => setDialog(true)} />
        <Button label={t('gallery.toast')} variant="secondary" onPress={() => toast.show({ message: t('gallery.toastMsg'), tone: 'success' })} />
        <Button testID="btn-undo" label={t('gallery.undoToast')} variant="secondary" onPress={() => toast.showUndo(t('gallery.undoMsg'), () => toast.show({ message: t('gallery.undone') }))} />

        <SectionHeader title={t('gallery.states')} />
        <View style={{ gap: 8 }}>
          <Skeleton width="70%" height={20} />
          <Skeleton width="45%" />
          <Skeleton width={48} height={48} round />
        </View>
        <OfflineBanner />
        <EmptyState icon="bike" title={t('gallery.emptyTitle')} body={t('gallery.emptyBody')} actionLabel={t('gallery.primary')} onAction={() => {}} />
        <ErrorState message={t('gallery.errorMsg')} onRetry={() => {}} />

        <SectionHeader title={t('gallery.hud')} />
        <HudNumber value="62" unit={t('gallery.kmh')} />
        <HudNumber value="48.3" unit="km" size="l" />
      </ScrollView>

      <Sheet visible={sheet} title={t('gallery.sheetTitle')} onClose={() => setSheet(false)} testID="sheet">
        <AppText variant="body" tone="text2">{t('gallery.sheetBody')}</AppText>
        <Button label={t('gallery.statusLive')} fullWidth onPress={() => setSheet(false)} />
      </Sheet>
      <Dialog
        testID="dialog"
        visible={dialog}
        title={t('gallery.dialogTitle')}
        body={t('gallery.dialogBody')}
        confirmLabel={t('gallery.danger')}
        cancelLabel={t('gallery.keep')}
        destructive
        onCancel={() => setDialog(false)}
        onConfirm={() => {
          setDialog(false);
          toast.showUndo(t('gallery.danger'), () => toast.show({ message: t('gallery.keep') }));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 96 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
