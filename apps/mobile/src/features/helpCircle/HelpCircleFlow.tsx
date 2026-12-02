/**
 * HelpCircleFlow (F3.6): Full 5-step help request flow.
 * Screen 1: Who should know? (SelectPeople)
 * Screen 2: What happened? (SelectProblem)
 * Screen 3: Sending in 5… (Countdown)
 * Screen 4: Sent — status ladder + nearby + actions (Sent)
 * Screen 5: Back on the road (Closed)
 */
import React from 'react';
import {
  View,
  ScrollView,
  Linking,
} from 'react-native';
import * as SMS from 'expo-sms';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  AppText,
  Button,
  Card,
  Avatar,
  Icon,
  EmptyState,
  OfflineBanner,
  type IconName, PressableX } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { LocationPreview } from '@/features/safety/LocationPreview';
import { locationHub } from '@/sim/sensors';
import { useRideStore } from '@/features/ride/rideStore';
import {
  useHelpRequest,
  COUNTDOWN_S,
  type UseHelpRequestDeps,
} from './useHelpRequest';
import { PROBLEM_ICONS, type HelpProblem } from './problemToCategory';
import { statusLabel } from './statusLadder';

const PROBLEMS: HelpProblem[] = ['puncture', 'fuel', 'wont_start', 'battery', 'lost', 'other'];

export type HelpCircleFlowProps = {
  initialProblem?: HelpProblem;
  deps?: UseHelpRequestDeps;
};

export function HelpCircleFlow({ initialProblem, deps }: HelpCircleFlowProps) {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const lastFix = useRideStore((s) => s.lastFix);
  // Ride fix if recording, else the sensor hub's last fix (stopping usually happens with no ride recording).
  // read once when the flow opens (a render must stay pure: no Date.now() in the render body)
  const [hubFix] = React.useState(() => {
    const f = locationHub.snapshot().latest;
    return f && Date.now() - f.t < 10 * 60_000 ? f : null;
  });
  const here = lastFix ?? hubFix;

  const {
    contacts,
    phase,
    selectedIds,
    toggleContact,
    selectAll,
    problem,
    chooseProblem,
    countdown,
    cancelCountdown,
    ladders,
    error,
    composerSmsBody,
    composerRecipients,
    offline,
    close,
    setPhase,
  } = useHelpRequest(here?.lat ?? null, here?.lng ?? null, deps);

  // Opened with a problem already chosen (help menu tile): the rider still picks WHO; "Next" then starts the
  // countdown for that problem. (Before: it skipped choosing people and could send to nobody.)
  const goNext = () => (initialProblem ? chooseProblem(initialProblem) : setPhase('selectProblem'));

  // ── Screen 1: Select people ────────────────────────────────────────────────
  if (phase === 'selectPeople') {
    const hasContacts = contacts.length > 0;
    return (
      <SafeAreaView
        testID="help-circle-screen"
        style={{ flex: 1, backgroundColor: c.bg }}
        edges={['top']}
      >
        <Header title={t('helpCircle.whoShouldKnow')} showBack />
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }}>
          {error && <OfflineBanner />}
          {!hasContacts ? (
            <EmptyState
              icon="convoy"
              title={t('helpCircle.emptyTitle')}
              body={t('helpCircle.emptyBody')}
              actionLabel={t('helpCircle.textSomeone')}
              onAction={() => {
                void SMS.sendSMSAsync([], t('helpCircle.smsDefault'));
              }}
            />
          ) : (
            <>
              {/* Everyone tile */}
              <PersonTile
                name={t('helpCircle.everyone')}
                relation={t('helpCircle.everyoneCaption', { count: contacts.length })}
                selected={selectedIds.size === contacts.length}
                onPress={selectAll}
                testID="tile-everyone"
              />

              {contacts.map((contact) => (
                <PersonTile
                  key={contact.id}
                  name={contact.name}
                  relation={contact.relationship ?? undefined}
                  selected={selectedIds.has(contact.id)}
                  onPress={() => toggleContact(contact.id)}
                  testID={`tile-${contact.id}`}
                />
              ))}

              {selectedIds.size === 0 ? (
                <Button
                  testID="help-circle-next"
                  label={t('common.next')}
                  variant="primary"
                  fullWidth
                  disabled
                  disabledReason={t('helpCircle.selectAtLeastOne')}
                  onPress={goNext}
                />
              ) : (
                <Button
                  testID="help-circle-next"
                  label={t('common.next')}
                  variant="primary"
                  fullWidth
                  onPress={goNext}
                />
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Screen 2: What happened? ───────────────────────────────────────────────
  if (phase === 'selectProblem') {
    return (
      <SafeAreaView
        testID="problem-screen"
        style={{ flex: 1, backgroundColor: c.bg }}
        edges={['top']}
      >
        <Header title={t('helpCircle.whatHappened')} showBack onBack={() => setPhase('selectPeople')} />
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }}>
          <LocationPreview fix={lastFix ?? locationHub.snapshot().latest} />

          {PROBLEMS.map((p) => (
            <ProblemTile
              key={p}
              label={t(`helpCircle.problems.${p}`)}
              icon={PROBLEM_ICONS[p]}
              onPress={() => chooseProblem(p)}
              testID={`problem-${p}`}
            />
          ))}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Screen 3: Countdown ────────────────────────────────────────────────────
  if (phase === 'countdown') {
    const selectedNames = contacts
      .filter((c) => selectedIds.has(c.id))
      .map((c) => c.name)
      .join(t('common.listSep', ' and '));

    return (
      <SafeAreaView
        testID="countdown-screen"
        style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}
        edges={['top']}
        accessible
        accessibilityLiveRegion="assertive"
      >
        <AppText variant="display" testID="countdown-number">{countdown}</AppText>
        <AppText
          variant="body"
          tone="text2"
          align="center"
          style={{ marginHorizontal: space[6], marginTop: space[2] }}
        >
          {t('helpCircle.sendingIn', {
            names: selectedNames,
            problem: problem ? t(`helpCircle.problems.${problem}`) : '',
            countdown,
          })}
        </AppText>

        {/* Countdown bar */}
        <View
          testID="countdown-bar"
          style={{
            height: 6,
            backgroundColor: c.border,
            borderRadius: radius.pill,
            width: '80%',
            marginTop: space[4],
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: '100%',
              backgroundColor: c.brand,
              width: `${(countdown / COUNTDOWN_S) * 100}%`,
            }}
          />
        </View>

        <Button
          testID="cancel-button"
          label={t('common.cancel')}
          variant="ghost"
          onPress={cancelCountdown}
          style={{ marginTop: space[6] }}
        />
      </SafeAreaView>
    );
  }

  // ── Screen 4: Sent ────────────────────────────────────────────────────────
  if (phase === 'sent' || phase === 'dispatching') {
    const sentContacts = contacts.filter((c) => selectedIds.has(c.id));
    const sentNames = sentContacts.map((c) => c.name).join(t('common.listSep', ' and '));
    const singleContact = sentContacts.length === 1 ? sentContacts[0] : undefined;

    return (
      <SafeAreaView
        testID="sent-screen"
        style={{ flex: 1, backgroundColor: c.bg }}
        edges={['top']}
      >
        <Header title={offline ? t('helpCircle.offlineSent') : t('helpCircle.sentTo', { names: sentNames })} />
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>

          {/* SMS composer prompt if needed */}
          {composerSmsBody && composerRecipients.length > 0 && (
            <Card testID="composer-card">
              <AppText variant="label" tone="text2">
                {offline ? t('helpCircle.smsReadyNotSent') : t('helpCircle.composerNote')}
              </AppText>
              <Button
                label={t('helpCircle.openSmsComposer')}
                variant="secondary"
                fullWidth
                onPress={() => {
                  void SMS.sendSMSAsync(
                    composerRecipients.map((r) => r.phoneE164 ?? '').filter(Boolean),
                    composerSmsBody,
                  );
                }}
              />
            </Card>
          )}

          {/* Per-person status chips — live region */}
          <View
            accessible
            accessibilityRole="summary"
            accessibilityLiveRegion="polite"
            testID="status-chips"
          >
            {sentContacts.map((contact) => {
              const ladder = ladders[contact.id];
              const label = offline
                ? t('helpCircle.smsReadyNotSent')
                : ladder
                  ? statusLabel(ladder.current, ladder.steps.seen, t)
                  : t('helpCircle.statusSending');
              return (
                <Card key={contact.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                  <Avatar name={contact.name} size={40} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="label">{contact.name}</AppText>
                    <AppText variant="caption" tone="text3">{label}</AppText>
                  </View>
                </Card>
              );
            })}
          </View>

          {/* Actions */}
          <View style={{ gap: space[2] }}>
            {singleContact?.phoneE164 && (
              <Button
                testID="call-contact-button"
                label={t('helpCircle.callContact', { name: singleContact.name })}
                variant="secondary"
                fullWidth
                onPress={() => {
                  void Linking.openURL(`tel:${singleContact.phoneE164}`);
                }}
              />
            )}
            <Button
              testID="make-visible-button"
              label={t('beacon.makeMeVisible')}
              variant="secondary"
              fullWidth
              onPress={() => router.push('/sos/beacon' as never)}
            />
            <Button
              testID="sorted-button"
              label={t('helpCircle.sorted')}
              variant="ghost"
              fullWidth
              onPress={() => void close('sorted')}
            />
            <Button
              testID="im-moving-button"
              label={t('helpCircle.imMoving')}
              variant="primary"
              fullWidth
              onPress={() => void close('moving')}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Screen 5: Closed / Back on the road ───────────────────────────────────
  return (
    <SafeAreaView
      testID="closed-screen"
      style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: space[6] }}
      edges={['top']}
    >
      <Icon name="safe" size={64} color={c.okInk} />
      <AppText variant="h1" align="center" style={{ marginTop: space[4] }}>
        {t('helpCircle.closedTitle')}
      </AppText>
      <AppText variant="body" tone="text2" align="center" style={{ marginTop: space[2] }}>
        {t('helpCircle.closedBody')}
      </AppText>
      <Button
        testID="done-button"
        label={t('common.done')}
        variant="primary"
        style={{ marginTop: space[6] }}
        onPress={() => router.replace('/(tabs)' as never)}
      />
    </SafeAreaView>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

type PersonTileProps = {
  name: string;
  relation?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
};

function PersonTile({ name, relation, selected, onPress, testID }: PersonTileProps) {
  const { colors: c, space, radius } = useTheme();
  return (
    <PressableX
      testID={testID}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        backgroundColor: selected ? c.brandTint : c.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: selected ? c.brand : c.border,
        padding: space[3],
        minHeight: 72,
      }}
    >
      <Avatar name={name} size={48} />
      <View style={{ flex: 1 }}>
        <AppText variant="label">{name}</AppText>
        {relation ? <AppText variant="caption" tone="text3">{relation}</AppText> : null}
      </View>
      {selected && <Icon name="check" size={20} color={c.brand} />}
    </PressableX>
  );
}

type ProblemTileProps = {
  label: string;
  icon: IconName;
  onPress: () => void;
  testID?: string;
};

function ProblemTile({ label, icon, onPress, testID }: ProblemTileProps) {
  const { colors: c, space, radius } = useTheme();
  return (
    <PressableX
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        backgroundColor: c.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.border,
        padding: space[4],
        minHeight: 72,
      }}
    >
      <Icon name={icon} size={28} color={c.text2} />
      <AppText variant="label" style={{ flex: 1 }}>{label}</AppText>
      <Icon name="chevron" size={20} color={c.text3} />
    </PressableX>
  );
}
