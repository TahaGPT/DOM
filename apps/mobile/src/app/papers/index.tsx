/** Papers wallet (F6.5): licence + each bike's papers. Everything is on this phone, so it works with no signal. */
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, SectionHeader, SwitchRow } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useBikes } from '@/features/garage/useBikes';
import { DocumentCard } from '@/features/documents/DocumentCard';
import { listDocs, originalsCheckEnabled, setOriginalsCheck } from '@/features/documents/documentsStore';
import { BIKE_DOC_TYPES, type DocType, type PaperDoc } from '@/features/documents/types';
import { GlassScreen } from '@/design/glass';

type Group = { key: string; title: string; bikeId: string | null; bikeLabel: string | null; types: DocType[] };

export default function PapersScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const { bikes } = useBikes();
  const [docs, setDocs] = useState<PaperDoc[]>(() => listDocs());
  const [originals, setOriginals] = useState(() => originalsCheckEnabled());
  useFocusEffect(useCallback(() => setDocs(listDocs()), []));

  const groups = useMemo<Group[]>(() => {
    const out: Group[] = [{ key: 'me', title: t('documents.yourPapers'), bikeId: null, bikeLabel: null, types: ['licence'] }];
    const seen = new Set<string>();
    for (const b of bikes) {
      seen.add(b.id);
      const label = b.nickname || `${b.make} ${b.model}`;
      out.push({ key: b.id, title: label, bikeId: b.id, bikeLabel: label, types: BIKE_DOC_TYPES });
    }
    // bikes that could not be loaded (no signal) still show their saved papers
    for (const d of docs) {
      if (d.bikeId && !seen.has(d.bikeId)) {
        seen.add(d.bikeId);
        out.push({ key: d.bikeId, title: d.bikeLabel ?? t('documents.bikeFallback'), bikeId: d.bikeId, bikeLabel: d.bikeLabel, types: BIKE_DOC_TYPES });
      }
    }
    return out;
  }, [bikes, docs, t]);

  const openEdit = (type: DocType, g: Group, id?: string) =>
    router.push({ pathname: '/papers/edit', params: { type, bikeId: g.bikeId ?? '', bikeLabel: g.bikeLabel ?? '', ...(id ? { id } : {}) } });

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="papers-screen">
      <Header title={t('documents.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[8] }}>
        {docs.length === 0 ? (
          <View style={{ gap: space[1] }} testID="papers-empty">
            <AppText variant="h2">{t('documents.emptyTitle')}</AppText>
          </View>
        ) : (
          <Button testID="papers-show-all" label={t('documents.showAll')} size="lg" pill fullWidth onPress={() => router.push('/papers/show')} />
        )}
        <AppText variant="caption" tone="text2" testID="papers-originals-note">{t('documents.originalsNote')}</AppText>

        {groups.map((g) => (
          <View key={g.key} style={{ gap: space[2] }}>
            <SectionHeader title={g.title} />
            <Card style={{ gap: space[2] }}>
              {g.types.map((type) => {
                const doc = docs.find((d) => d.type === type && d.bikeId === g.bikeId);
                return doc ? (
                  <DocumentCard key={doc.id} doc={doc} onShow={() => router.push({ pathname: '/papers/show', params: { id: doc.id } })} onEdit={() => openEdit(type, g, doc.id)} />
                ) : (
                  <Button key={type} testID={`add-${type}-${g.bikeId ?? 'me'}`} label={t('documents.add', { what: t(`documents.types.${type}`) })} variant="secondary" pill icon="add" fullWidth onPress={() => openEdit(type, g)} />
                );
              })}
            </Card>
          </View>
        ))}

        <Card style={{ gap: space[2] }}>
          <SwitchRow testID="papers-originals" label={t('documents.originalsToggle')} description={t('documents.originalsToggleHint')} value={originals} onChange={(v) => { setOriginals(v); setOriginalsCheck(v); }} />
          <AppText variant="caption" tone="text3">{t('documents.privacy')}</AppText>
        </Card>
      </ScrollView>
    </GlassScreen>
  );
}
