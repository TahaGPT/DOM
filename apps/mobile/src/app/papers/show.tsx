/**
 * Show to officer (F6.5): full-screen, black, brightness up, one paper per page (swipe for the next).
 * The "carry the originals" note is pinned on every page: a photo may not be accepted.
 */
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, ScrollView, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Brightness from 'expo-brightness';
import { useKeepAwake } from 'expo-keep-awake';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '@dom/tokens';
import { AppText, Button } from '@/design/components';
import { docA11y, docTitle, ExpiryChip, type Tr } from '@/features/documents/DocumentCard';
import { listDocs } from '@/features/documents/documentsStore';
import { expiryOf } from '@/features/documents/expiry';

export default function ShowToOfficer() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const docs = useMemo(() => listDocs().filter((d) => d.photos.length > 0), []);
  const start = Math.max(0, docs.findIndex((d) => d.id === id));
  const [page, setPage] = useState(start);
  useKeepAwake();

  useEffect(() => {
    let before: number | null = null;
    (async () => {
      try {
        before = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(1);
      } catch {
        // no brightness control (web, or denied): the screen still works
      }
    })();
    return () => {
      if (before != null) void Brightness.setBrightnessAsync(before).catch(() => {});
    };
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.dark.bg }} testID="officer-screen">
      {docs.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}>
          <AppText variant="h2" align="center">{t('documents.officer.none')}</AppText>
          <Button label={t('documents.officer.back')} onPress={() => router.back()} />
        </View>
      ) : (
        <>
          <FlatList
            data={docs}
            horizontal
            pagingEnabled
            initialScrollIndex={start}
            getItemLayout={(_d, i) => ({ length: width, offset: width * i, index: i })}
            keyExtractor={(d) => d.id}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => (
              <View style={{ width, flex: 1 }} testID={`officer-page-${item.id}`}>
                <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
                  <AppText variant="h2" accessibilityLabel={docA11y(t as unknown as Tr, item)}>{docTitle(t as unknown as Tr, item)}</AppText>
                  <ExpiryChip expiry={expiryOf(item.expiryDate)} />
                  {item.photos.map((uri, i) => (
                    <Image key={uri} source={{ uri }} resizeMode="contain" style={{ width: '100%', height: 360 }} accessibilityLabel={i === 0 ? t('documents.officer.front') : t('documents.officer.side', { n: i + 1 })} />
                  ))}
                </ScrollView>
              </View>
            )}
          />
          <View style={{ padding: 12, gap: 8 }}>
            <AppText variant="label" align="center" testID="officer-note">{t('documents.originalsNote')}</AppText>
            <AppText variant="caption" tone="text2" align="center">{docs.length > 1 ? `${t('documents.officer.page', { n: page + 1, total: docs.length })} · ${t('documents.officer.swipe')}` : ''}</AppText>
            <Button testID="officer-close" label={t('common.close')} variant="secondary" fullWidth onPress={() => router.back()} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
