/**
 * Interactive GestureTutorial (F2.3).
 *
 * 5 cards covering all RideMode gestures:
 *   regroup (↓), quickFind (↑), speakStatus (2×), panels (↔), sos (3s hold).
 * Each card has an interactive practice target with haptic + confirmation pill.
 * Used in onboarding step 6 and replayable from Settings / Help.
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { haptic } from '@/design/haptics';
import { AppText, Button, Card, Icon, StatusPill, type IconName } from '@/design/components';

export type TutorialCardSpec = {
  id: string;
  icon: IconName;
  arrow: string;
};

export const TUTORIAL_CARDS: readonly TutorialCardSpec[] = [
  { id: 'regroup', icon: 'convoy', arrow: '↓' },
  { id: 'quickFind', icon: 'fuel', arrow: '↑' },
  { id: 'status', icon: 'live', arrow: '2×' },
  { id: 'panels', icon: 'route', arrow: '↔' },
  { id: 'sos', icon: 'sos', arrow: '3s' },
];

export type GestureTutorialProps = {
  initialPracticed?: string[];
  onPractice?: (practiced: string[]) => void;
  onFinish: (practiced: string[]) => void;
  onSkip: (practiced: string[]) => void;
};

export function GestureTutorial({
  initialPracticed = [],
  onPractice,
  onFinish,
  onSkip,
}: GestureTutorialProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [practiced, setPracticed] = useState<string[]>(initialPracticed);

  function practice(id: string) {
    haptic.success();
    if (practiced.includes(id)) return;
    const next = [...practiced, id];
    setPracticed(next);
    onPractice?.(next);
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[6], gap: space[4], paddingBottom: space[12] }}
      testID="gesture-tutorial"
    >
      <AppText variant="h1" accessibilityRole="header">
        {t('onboarding.tutorial.title')}
      </AppText>
      <AppText variant="body" tone="text2">
        {t('onboarding.tutorial.body')}
      </AppText>

      {TUTORIAL_CARDS.map((g) => {
        const done = practiced.includes(g.id);
        return (
          <Card key={g.id} variant={done ? 'glow' : 'raised'} testID={`gesture-card-${g.id}`}>
            <View style={{ gap: space[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                  <Icon name={g.icon} size={22} color={c.brandInk} />
                  <AppText variant="h2">{`${g.arrow}  ${t(`onboarding.tutorial.items.${g.id}.title`)}`}</AppText>
                </View>
                {done ? (
                  <StatusPill
                    testID={`gesture-done-${g.id}`}
                    tone="ok"
                    icon="check"
                    label={t(`onboarding.tutorial.items.${g.id}.confirmed`)}
                  />
                ) : null}
              </View>
              <AppText variant="body" tone="text2">
                {t(`onboarding.tutorial.items.${g.id}.hint`)}
              </AppText>
              <Button
                testID={`gesture-practice-${g.id}`}
                label={done ? t('onboarding.tutorial.practicedAgain') : t('onboarding.tutorial.tryIt')}
                variant={done ? 'secondary' : 'primary'}
                size="md"
                onPress={() => practice(g.id)}
              />
            </View>
          </Card>
        );
      })}

      <View style={{ gap: space[3], marginTop: space[2] }}>
        <Button
          testID="tutorial-finish"
          label={t('onboarding.tutorial.finish')}
          size="lg"
          fullWidth
          onPress={() => onFinish(practiced)}
        />
        <Button
          testID="tutorial-skip"
          label={t('onboarding.tutorial.skip')}
          variant="ghost"
          fullWidth
          onPress={() => onSkip(practiced)}
        />
      </View>
    </ScrollView>
  );
}

