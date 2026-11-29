/**
 * Rescue Tag settings screen (F3.8):
 *   - Off by default; nothing is public until toggled on and saved.
 *   - Separate toggles for each emergency contact + optional medical notes (<= 200 chars).
 *   - Live preview of the exact public page before printing/saving.
 *   - Save sticker (PDF via expo-print) & Save lock-screen image (via react-native-view-shot + expo-sharing).
 *   - Revoke & rotate token in one tap (with confirmation Dialog).
 *   - Scan log summary ("Scanned N times · last <date>").
 */
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import QRCode from 'react-native-qrcode-svg';
import { captureRef } from 'react-native-view-shot';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  AppText,
  Button,
  Card,
  Dialog,
  Divider,
  EmptyState,
  SectionHeader,
  Switch,
  TextField,
  useToast,
} from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { useContacts } from '@/features/contacts/useContacts';
import {
  buildRescueTagUrl,
  buildStickerHtml,
  defaultRescueTagConfig,
  fetchRescueTag,
  RESCUE_TAG_MAX_NOTE,
  revokeRescueTag,
  saveRescueTag,
  type RescueTagConfig,
  type RescueTagScan,
} from './rescueTagStore';

export function RescueTagSettings() {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const toast = useToast();
  const { contacts, loading: contactsLoading } = useContacts();

  const [config, setConfig] = useState<RescueTagConfig>(defaultRescueTagConfig);
  const [scans, setScans] = useState<RescueTagScan[]>([]);
  const [firstName, setFirstName] = useState('Rider');
  const [saving, setSaving] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const lockCardRef = useRef<ComponentRef<typeof View> | null>(null);
  const qrSvgRef = useRef<{ toDataURL?: (cb: (data: string) => void) => void } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchRescueTag()
      .then((res) => {
        if (cancelled) return;
        setConfig(res.config);
        setScans(res.scans);
        setFirstName(res.firstName);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const publicUrl = buildRescueTagUrl(config.token);
  const noPage = publicUrl ? {} : ({ disabled: true, disabledReason: t('rescueTag.notDeployed') } as const);
  const selectedContacts = contacts.filter((ct) => config.showContacts.includes(ct.id));

  const toggleContact = useCallback((contactId: string, on: boolean) => {
    setConfig((prev) => {
      const next = on
        ? Array.from(new Set([...prev.showContacts, contactId]))
        : prev.showContacts.filter((id) => id !== contactId);
      return { ...prev, showContacts: next };
    });
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const saved = await saveRescueTag(config);
      setConfig(saved);
      toast.show({ message: t('rescueTag.savedToast'), tone: 'success' });
    } catch {
      toast.show({ message: t('rescueTag.saveError'), tone: 'error' });
    } finally {
      setSaving(false);
    }
  }, [config, t, toast]);

  const handleSaveStickerPdf = useCallback(async () => {
    try {
      const svgMarkup = await new Promise<string>((resolve) => {
        if (qrSvgRef.current?.toDataURL) {
          qrSvgRef.current.toDataURL((base64) => {
            resolve(`<img src="data:image/png;base64,${base64}" width="140" height="140" />`);
          });
        } else {
          resolve(`<div style="width:140px;height:140px;border:1px solid #000">QR</div>`);
        }
      });
      if (!publicUrl) return;
      const html = buildStickerHtml({ url: publicUrl, firstName, qrSvgMarkup: svgMarkup });
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      }
      toast.show({ message: t('rescueTag.stickerSaved'), tone: 'success' });
    } catch {
      toast.show({ message: t('rescueTag.exportError'), tone: 'error' });
    }
  }, [firstName, publicUrl, t, toast]);

  const handleSaveLockImage = useCallback(async () => {
    try {
      if (!lockCardRef.current) return;
      const uri = await captureRef(lockCardRef.current as Parameters<typeof captureRef>[0], {
        format: 'png',
        quality: 1,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png' });
      }
      toast.show({ message: t('rescueTag.lockImageSaved'), tone: 'success' });
    } catch {
      toast.show({ message: t('rescueTag.exportError'), tone: 'error' });
    }
  }, [t, toast]);

  const handleConfirmRevoke = useCallback(async () => {
    setConfirmRevoke(false);
    try {
      const rotated = await revokeRescueTag(config);
      setConfig(rotated);
      setScans([]);
      toast.show({ message: t('rescueTag.revokedToast'), tone: 'info' });
    } catch {
      toast.show({ message: t('rescueTag.saveError'), tone: 'error' });
    }
  }, [config, t, toast]);

  const latestScan = scans[0];
  const lastScanText = latestScan
    ? t('rescueTag.scanSummary', {
        count: scans.length,
        date: new Date(latestScan.scannedAt).toLocaleString(),
      })
    : t('rescueTag.noScans');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="rescue-tag-screen">
      <Header title={t('rescueTag.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        {!contactsLoading && contacts.length === 0 ? (
          <Card testID="rescue-tag-empty">
            <View style={{ gap: space[3] }}>
              <EmptyState
                icon="convoy"
                title={t('rescueTag.emptyTitle')}
                body={t('rescueTag.emptyBody')}
              />
              <Button
                testID="rescue-tag-add-contact"
                label={t('rescueTag.addContactBtn')}
                variant="primary"
                fullWidth
                onPress={() => router.push('/settings/contacts')}
              />
            </View>
          </Card>
        ) : (
          <>
            <Card>
              <View style={{ gap: space[2] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flex: 1, paddingRight: space[3] }}>
                    <AppText variant="body">{t('rescueTag.enableToggle')}</AppText>
                    <AppText variant="caption" tone="text2">
                      {t('rescueTag.enableHint')}
                    </AppText>
                  </View>
                  <Switch
                    value={config.active}
                    onChange={(v) => setConfig((prev) => ({ ...prev, active: v }))}
                    accessibilityLabel={t('rescueTag.enableToggle')}
                    testID="rescue-tag-active-toggle"
                  />
                </View>
              </View>
            </Card>

            <SectionHeader title={t('rescueTag.contactsSection')} />
            <Card>
              <View style={{ gap: space[3] }}>
                {contacts.map((ct, idx) => {
                  const checked = config.showContacts.includes(ct.id);
                  return (
                    <View key={ct.id}>
                      {idx > 0 ? <Divider /> : null}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingTop: idx > 0 ? space[2] : 0,
                        }}
                      >
                        <View style={{ flex: 1, paddingRight: space[3] }}>
                          <AppText variant="body">{ct.name}</AppText>
                          {ct.relationship ? (
                            <AppText variant="caption" tone="text3">
                              {ct.relationship}
                            </AppText>
                          ) : null}
                        </View>
                        <Switch
                          value={checked}
                          onChange={(on) => toggleContact(ct.id, on)}
                          accessibilityLabel={ct.name}
                          testID={`rescue-tag-contact-${ct.id}`}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>

            <SectionHeader title={t('rescueTag.medicalSection')} />
            <Card>
              <TextField
                testID="rescue-tag-medical-input"
                label={t('rescueTag.medicalLabel')}
                placeholder={t('rescueTag.medicalPlaceholder')}
                value={config.medicalNote}
                onChangeText={(txt) =>
                  setConfig((prev) => ({ ...prev, medicalNote: txt.slice(0, RESCUE_TAG_MAX_NOTE) }))
                }
                multiline
                maxLength={RESCUE_TAG_MAX_NOTE}
                helper={`${config.medicalNote.length}/${RESCUE_TAG_MAX_NOTE}`}
              />
            </Card>

            <Button
              testID="rescue-tag-save"
              label={t('rescueTag.saveBtn')}
              variant="primary"
              fullWidth
              loading={saving}
              onPress={handleSave}
            />

            <SectionHeader title={t('rescueTag.previewSection')} />
            <Card testID="rescue-tag-preview">
              <View style={{ gap: space[3] }}>
                <AppText variant="caption" tone="brandInk">
                  {config.active ? t('rescueTag.previewActiveBadge') : t('rescueTag.previewOffBadge')}
                </AppText>
                <AppText variant="h2" testID="rescue-tag-preview-heading">
                  {t('rescueTag.publicHeading')}
                </AppText>
                <AppText variant="body" tone="text2">
                  {t('rescueTag.publicContactsHeading', { name: firstName })}
                </AppText>

                {selectedContacts.length === 0 ? (
                  <AppText variant="caption" tone="text3" testID="rescue-tag-preview-no-contacts">
                    {t('rescueTag.previewNoContacts')}
                  </AppText>
                ) : (
                  <View style={{ gap: space[2] }} testID="rescue-tag-preview-contacts">
                    {selectedContacts.map((ct) => (
                      <View
                        key={ct.id}
                        style={{
                          backgroundColor: c.brand,
                          borderRadius: radius.md,
                          paddingVertical: space[3],
                          paddingHorizontal: space[4],
                          alignItems: 'center',
                        }}
                      >
                        <AppText variant="label" tone="onBrand">
                          {t('rescueTag.publicCallBtn', { name: ct.name })}
                        </AppText>
                      </View>
                    ))}
                  </View>
                )}

                <View
                  style={{
                    backgroundColor: c.surface2,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.border,
                    paddingVertical: space[3],
                    paddingHorizontal: space[4],
                    alignItems: 'center',
                  }}
                >
                  <AppText variant="label">{t('rescueTag.publicTextLocationBtn')}</AppText>
                </View>

                {config.medicalNote.trim().length > 0 ? (
                  <View
                    testID="rescue-tag-preview-medical"
                    style={{
                      backgroundColor: c.surface2,
                      borderRadius: radius.md,
                      padding: space[3],
                      gap: 4,
                    }}
                  >
                    <AppText variant="caption" tone="text2">
                      {t('rescueTag.publicMedicalTitle')}
                    </AppText>
                    <AppText variant="body">{config.medicalNote.trim()}</AppText>
                  </View>
                ) : null}

                <AppText variant="caption" tone="sosInk">
                  {t('rescueTag.publicEmergencyLine')}
                </AppText>
              </View>
            </Card>

            <SectionHeader title={t('rescueTag.qrSection')} />
            <View
              ref={lockCardRef}
              collapsable={false}
              style={{
                backgroundColor: c.surface,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: c.borderStrong,
                padding: space[5],
                alignItems: 'center',
                gap: space[3],
              }}
              testID="rescue-tag-lock-card"
            >
              <AppText variant="label" tone="brandInk">
                {t('rescueTag.stickerBanner')}
              </AppText>
              <View style={{ backgroundColor: c.text1, padding: space[3], borderRadius: radius.md }}>
                <QRCode
                  value={publicUrl ?? 'https://example.invalid'}
                  size={160}
                  color={c.bg}
                  backgroundColor={c.text1}
                  getRef={(ref) => {
                    qrSvgRef.current = ref;
                  }}
                />
              </View>
              <AppText variant="caption" tone="text2" testID="rescue-tag-url">
                {publicUrl ? `${firstName} · ${publicUrl}` : t('rescueTag.notDeployed')}
              </AppText>
            </View>

            <View style={{ gap: space[2] }}>
              <Button
                testID="rescue-tag-save-pdf"
                label={t('rescueTag.saveStickerPdf')}
                variant="secondary"
                fullWidth
                onPress={handleSaveStickerPdf}
                {...noPage}
              />
              <Button
                testID="rescue-tag-save-image"
                label={t('rescueTag.saveLockImage')}
                variant="secondary"
                fullWidth
                onPress={handleSaveLockImage}
                {...noPage}
              />
              <Button
                testID="rescue-tag-revoke"
                label={t('rescueTag.revokeBtn')}
                variant="ghost"
                fullWidth
                onPress={() => setConfirmRevoke(true)}
              />
            </View>

            <SectionHeader title={t('rescueTag.scanLogSection')} />
            <Card>
              <AppText variant="body" tone="text2" testID="rescue-tag-scan-log">
                {lastScanText}
              </AppText>
            </Card>
          </>
        )}
      </ScrollView>

      <Dialog
        visible={confirmRevoke}
        title={t('rescueTag.revokeConfirmTitle')}
        body={t('rescueTag.revokeConfirmBody')}
        confirmLabel={t('rescueTag.revokeConfirmAction')}
        cancelLabel={t('rescueTag.revokeCancelAction')}
        destructive
        onConfirm={handleConfirmRevoke}
        onCancel={() => setConfirmRevoke(false)}
      />
    </SafeAreaView>
  );
}

