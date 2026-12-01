import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill } from '@/design/components';
import { expiryOf, parseDay, type Expiry } from './expiry';
import type { PaperDoc } from './types';

export type Tr = (k: string, o?: Record<string, unknown>) => string;

/** "Expires in 12 days" / "Expired 3 days ago": words + icon + colour, never colour alone. */
export function ExpiryChip({ expiry, testID }: { expiry: Expiry; testID?: string }) {
  const { t } = useTranslation();
  const { level, daysLeft } = expiry;
  if (level === 'none') return <StatusPill testID={testID} tone="neutral" icon="info" label={t('documents.expiry.none')} />;
  const n = Math.abs(daysLeft ?? 0);
  const label = level === 'expired' ? t('documents.expiry.expired', { count: n }) : daysLeft === 0 ? t('documents.expiry.today') : t('documents.expiry.ok', { count: n });
  return <StatusPill testID={testID} tone={level === 'ok' ? 'ok' : level === 'caution' ? 'caution' : 'sos'} icon={level === 'ok' ? 'check' : level === 'caution' ? 'clock' : 'alert'} label={label} />;
}

export function docTitle(t: Tr, d: Pick<PaperDoc, 'type' | 'bikeLabel'>): string {
  return d.bikeLabel ? `${t(`documents.types.${d.type}`)} · ${d.bikeLabel}` : t(`documents.types.${d.type}`);
}

/** The text a screen reader says: "Driving licence, expires 3 March 2027". */
export function docA11y(t: Tr, d: PaperDoc, today: Date = new Date()): string {
  const e = parseDay(d.expiryDate);
  const when = e ? t('documents.expiry.on', { date: e.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' }) }) : t('documents.expiry.none');
  void today;
  return `${docTitle(t, d)}, ${when}`;
}

export function DocumentCard({ doc, onShow, onEdit, today }: { doc: PaperDoc; onShow: () => void; onEdit: () => void; today?: Date }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  return (
    <Card testID={`doc-${doc.id}`} style={{ gap: space[2] }}>
      <AppText variant="h2" accessibilityLabel={docA11y(t as unknown as Tr, doc, today)}>{docTitle(t as unknown as Tr, doc)}</AppText>
      <ExpiryChip testID={`doc-expiry-${doc.id}`} expiry={expiryOf(doc.expiryDate, today)} />
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <View style={{ flex: 1 }}>
          <Button testID={`doc-show-${doc.id}`} label={t('documents.show')} fullWidth onPress={onShow} />
        </View>
        <Button testID={`doc-edit-${doc.id}`} label={t('documents.edit')} variant="secondary" onPress={onEdit} />
      </View>
    </Card>
  );
}
