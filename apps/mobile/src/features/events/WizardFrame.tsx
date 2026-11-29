/** Frame for the 4 create-ride steps (F4.1): header with step count, persistent summary (steps 2–4), footer actions. */
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { SummaryCard } from './SummaryCard';
import { useCreateRide } from './createStore';

export function WizardFrame({ step, title, children, footer, testID }: { step: 1 | 2 | 3 | 4; title: string; children: ReactNode; footer: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const draft = useCreateRide((s) => s.draft);
  const editing = useCreateRide((s) => s.editing);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID={testID}>
      <Header title={editing ? t('events.create.editTitle') : t('events.create.title')} showBack />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[8] }}>
          <View style={{ gap: space[1] }}>
            <AppText variant="caption" tone="text3" testID="wizard-step">
              {t('events.create.step', { n: step, total: 4 })}
            </AppText>
            <AppText variant="h1" accessibilityRole="header">{title}</AppText>
          </View>
          {step > 1 && <SummaryCard draft={draft} />}
          {children}
        </ScrollView>
        <View style={{ padding: space[4], gap: space[2], borderTopWidth: 1, borderTopColor: c.border }}>{footer}</View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
