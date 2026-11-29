/** Nearby tab placeholder (F1.6 → filled by Phase 5). */
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Icon } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function NearbyTab() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="nearby-screen">
      <Header title={t('tabs.nearby')} />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: space[4],
          paddingBottom: space[10],
        }}
      >
        <Card variant="glow" testID="nearby-unavailable-card">
          <View style={{ alignItems: 'center', gap: space[3], paddingVertical: space[3] }}>
            <View
              style={{
                width: 88,
                height: 88,
                borderRadius: 44,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.brandTint,
              }}
            >
              <Icon name="location" size={40} color={c.brandInk} />
            </View>
            <AppText variant="caption" tone="brandInk">
              {t('tabs.nearby')}
            </AppText>
            <AppText variant="h1" align="center" accessibilityRole="header">
              {t('shell.nearbyTitle')}
            </AppText>
            <AppText variant="body" tone="text2" align="center">
              {t('shell.nearbyBody')}
            </AppText>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

