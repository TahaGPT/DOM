/**
 * Host's rotating check-in code (F4.3). A new code is fetched when the current minute ends; the server accepts the
 * current and the previous one, so a screenshot stops working within about two minutes.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import QRCode from 'react-native-qrcode-svg';
import { colors } from '@dom/tokens';
import { useTheme } from '@/design/theme';
import { AppText, Card, ErrorState, Skeleton } from '@/design/components';
import { fetchQrToken } from './lobby';

export function CheckinQr({ eventId }: { eventId: string }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    fetchQrToken(eventId)
      .then((r) => {
        if (!alive) return;
        setToken(r.token);
        setFailed(false);
        const wait = Math.min(60_000, Math.max(5_000, Date.parse(r.expiresAt) - Date.now() + 500));
        timer = setTimeout(() => setAttempt((n) => n + 1), wait);
      })
      .catch(() => {
        if (!alive) return;
        // never leave an old code on screen: it would be refused
        setToken(null);
        setFailed(true);
      });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [eventId, attempt]);

  return (
    <Card testID="checkin-qr">
      <View style={{ alignItems: 'center', gap: space[3] }}>
        {failed ? (
          <ErrorState message={t('events.lobby.qrFailed')} onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />
        ) : token ? (
          // scanners need dark-on-light with a quiet zone, in both themes
          <View style={{ padding: space[4], backgroundColor: colors.dark.text1 }} accessible accessibilityLabel={t('events.lobby.qrLabel')}>
            <QRCode value={token} size={220} color={colors.dark.bg} backgroundColor={colors.dark.text1} />
          </View>
        ) : (
          <Skeleton width={220} height={220} />
        )}
        <AppText variant="caption" tone="text2" align="center">{t('events.lobby.qrHelp')}</AppText>
      </View>
    </Card>
  );
}
