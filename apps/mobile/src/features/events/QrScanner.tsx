/** Rider's scanner for the host's check-in code (F4.3). The camera runs only while this card is open. */
import { useRef } from 'react';
import { Linking, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card } from '@/design/components';

export function QrScanner({ onScan, onClose }: { onScan: (text: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { space, radius } = useTheme();
  const [permission, request] = useCameraPermissions();
  const last = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const scanned = (data: string) => {
    // the camera reports the same code many times a second
    if (data === last.current.text && Date.now() - last.current.at < 4000) return;
    last.current = { text: data, at: Date.now() };
    onScan(data);
  };

  return (
    <Card testID="qr-scanner">
      <View style={{ gap: space[3] }}>
        {Platform.OS === 'web' ? (
          <AppText variant="body" tone="text2">{t('events.lobby.scanPhoneOnly')}</AppText>
        ) : !permission ? null : permission.granted ? (
          <View style={{ height: 280, overflow: 'hidden', borderRadius: radius.md }}>
            <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(r) => scanned(r.data)} />
          </View>
        ) : (
          <>
            <AppText variant="body" tone="text2">{t('events.lobby.cameraWhy')}</AppText>
            <Button
              testID="camera-allow"
              label={t(permission.canAskAgain ? 'events.lobby.cameraAllow' : 'events.lobby.cameraSettings')}
              onPress={() => void (permission.canAskAgain ? request() : Linking.openSettings())}
            />
          </>
        )}
        <Button testID="scanner-close" label={t('events.lobby.scanClose')} variant="ghost" onPress={onClose} />
      </View>
    </Card>
  );
}
