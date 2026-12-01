/**
 * Simulation menu (F1.7, dev builds only). Open from the Welcome screen's dev button or dom://dev/menu.
 * (The spec's 3-finger long-press is deferred to F1.6 with the navigation shell; shake is never used because it would
 * fight crash detection.)
 */
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { emergencyNumber } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, HudNumber, SectionHeader, SegmentedControl, StatusPill, SwitchRow, useToast } from '@/design/components';
import { applyDevCommand } from './commands';
import { useSimLog } from './convoyBridge';
import { GPS_FIXTURE_NAMES, SENSOR_FIXTURE_NAMES } from './devLinks';
import { DEV_TEXT as T, FIXTURE_LABELS } from './devText';
import { useCurrentLocation, useCurrentMotion } from './sensors';
import { useSim } from './simStore';

const SPEEDS = ['1', '5', '10', '20'] as const;
const BOT_COUNTS = ['0', '2', '4', '6'] as const;

export function DevMenu() {
  const sim = useSim();
  const simLog = useSimLog();
  const { colors: c } = useTheme();
  const toast = useToast();
  const [readReal, setReadReal] = useState(false);
  const loc = sim.location;
  const replaying = loc.mode === 'replay';
  const emergency = emergencyNumber('rescue');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="sim-menu">
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="h1" accessibilityRole="header">
          {T.title}
        </AppText>
        <AppText variant="caption" tone="text2">
          {T.intro}
        </AppText>

        <SectionHeader title={T.location} />
        <SegmentedControl<'real' | 'replay'>
          testID="loc-mode"
          accessibilityLabel={T.location}
          value={loc.mode === 'replay' ? 'replay' : 'real'}
          onChange={(m) =>
            applyDevCommand(m === 'real' ? { type: 'gps-real' } : { type: 'gps', fixture: 'city-commute', speed: 10, loop: false })
          }
          options={[{ value: 'real', label: T.real }, { value: 'replay', label: T.replay }]}
        />
        {loc.mode === 'bot' && <AppText variant="caption" tone="text2" testID="loc-bot">{T.locBot}</AppText>}
        {replaying && (
          <>
            <View style={styles.wrap}>
              {GPS_FIXTURE_NAMES.map((f) => (
                <Chip
                  key={f}
                  testID={`fixture-${f}`}
                  label={FIXTURE_LABELS[f] ?? f}
                  icon="route"
                  selected={loc.fixture === f}
                  onPress={() => applyDevCommand({ type: 'gps', fixture: f, speed: loc.speed, loop: loc.loop })}
                />
              ))}
            </View>
            <AppText variant="label" tone="text2">
              {T.speed}
            </AppText>
            <SegmentedControl
              testID="replay-speed"
              accessibilityLabel={T.speed}
              value={String(loc.speed) as (typeof SPEEDS)[number]}
              onChange={(s) => applyDevCommand({ type: 'gps', fixture: loc.fixture, speed: Number(s), loop: loc.loop })}
              options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))}
            />
            <SwitchRow testID="replay-loop" label={T.loop} value={loc.loop} onChange={(v) => applyDevCommand({ type: 'gps', fixture: loc.fixture, speed: loc.speed, loop: v })} />
          </>
        )}
        {replaying || readReal ? (
          <LocationReadout source={replaying ? `${T.replay} · ${FIXTURE_LABELS[loc.fixture] ?? loc.fixture} · ${loc.speed}×` : T.real} />
        ) : (
          <Button testID="read-real" label={T.live} variant="secondary" icon="location" onPress={() => setReadReal(true)} />
        )}

        <SectionHeader title={T.motion} />
        <AppText variant="caption" tone="text2">
          {T.motionHint}
        </AppText>
        <View style={styles.wrap}>
          {SENSOR_FIXTURE_NAMES.map((f) => (
            <Chip
              key={f}
              testID={`trace-${f}`}
              label={FIXTURE_LABELS[f] ?? f}
              icon={f === 'simulated-lowside' ? 'alert' : 'info'}
              selected={sim.motion.mode === 'replay' && sim.motion.fixture === f}
              onPress={() => applyDevCommand({ type: 'crash', trace: f })}
            />
          ))}
        </View>
        {sim.motion.mode === 'replay' && <MotionReadout name={FIXTURE_LABELS[sim.motion.fixture] ?? sim.motion.fixture} />}

        <SectionHeader title={T.bots} />
        <AppText variant="caption" tone="text2">
          {T.botsHint}
        </AppText>
        <SegmentedControl
          testID="bot-count"
          accessibilityLabel={T.botCount}
          value={String(sim.bots.count) as (typeof BOT_COUNTS)[number]}
          onChange={(n) => applyDevCommand({ type: 'bots', n: Number(n), route: 'isb-murree', me: null })}
          options={BOT_COUNTS.map((n) => ({ value: n, label: n }))}
        />
        {sim.bots.running && (
          <>
            <AppText variant="caption" tone="text2" testID="sim-group-live">{T.groupLive}</AppText>
            <AppText variant="label">{T.rideAs}</AppText>
            <AppText variant="caption" tone="text3">{T.rideAsHint}</AppText>
            <View style={styles.wrap}>
              <Chip testID="ride-as-none" label={T.rideAsNone} selected={sim.bots.me === null} onPress={() => applyDevCommand({ type: 'bots-me', me: null })} />
              {sim.bots.states.map((b) => (
                <Chip key={b.id} testID={`ride-as-${b.id}`} label={`${b.id} · ${b.name}`} selected={sim.bots.me === b.id} onPress={() => applyDevCommand({ type: 'bots-me', me: b.id })} />
              ))}
            </View>
          </>
        )}
        {sim.bots.states.map((b) => (
          <Card key={b.id} testID={`bot-${b.id}`}>
            <AppText variant="label">{b.name}{b.id === sim.bots.me ? ` (${T.iAmBot})` : ''}</AppText>
            <AppText variant="caption" tone="text2">
              {T.botLine(b.progress / 1000, b.speed * 3.6, (b.silent ? T.silentTag : '') + (b.crashed ? T.crashedTag : ''))}
            </AppText>
            <View style={styles.wrap}>
              <Chip testID={`bot-${b.id}-behind`} label={T.behind} onPress={() => applyDevCommand({ type: 'bot', id: b.id, action: 'fall-behind', metres: 1500 })} />
              <Chip label={T.ahead} onPress={() => applyDevCommand({ type: 'bot', id: b.id, action: 'surge-ahead', metres: 1500 })} />
              <Chip
                label={b.silent ? T.resume : T.silent}
                selected={b.silent}
                onPress={() => applyDevCommand({ type: 'bot', id: b.id, action: b.silent ? 'resume' : 'go-silent', metres: 0 })}
              />
              <Chip label={T.crash} selected={b.crashed} onPress={() => applyDevCommand({ type: 'bot', id: b.id, action: 'crash', metres: 0 })} />
              <Chip label={T.regroup} onPress={() => applyDevCommand({ type: 'bot', id: b.id, action: 'regroup', metres: 0 })} />
              {b.id !== sim.bots.me && (
                <>
                  <Chip testID={`bot-${b.id}-say-fuel`} label={T.botSays('fuel stop')} onPress={() => applyDevCommand({ type: 'bot-say', id: b.id, phrase: 'fuel_stop', to: 'all' })} />
                  <Chip testID={`bot-${b.id}-say-police`} label={T.botSays('police check')} onPress={() => applyDevCommand({ type: 'bot-say', id: b.id, phrase: 'police_check', to: 'all' })} />
                  <Chip testID={`bot-${b.id}-ping-pull`} label={T.pingPulling} onPress={() => applyDevCommand({ type: 'bot-ping', id: b.id, kind: 'pulling_over' })} />
                  <Chip testID={`bot-${b.id}-ping-regroup`} label={T.pingRegroup} onPress={() => applyDevCommand({ type: 'bot-ping', id: b.id, kind: 'regroup' })} />
                </>
              )}
            </View>
          </Card>
        ))}

        {sim.bots.running && (
          <>
            <SectionHeader title={T.sentToBots} />
            {simLog.lines.length === 0 ? (
              <AppText variant="caption" tone="text3">{T.sentNothing}</AppText>
            ) : (
              simLog.lines.map((l, i) => (
                <AppText key={`${i}-${l}`} variant="caption" testID={`sim-log-${i}`}>{l}</AppText>
              ))
            )}
          </>
        )}

        <SectionHeader title={T.emergency} />
        <StatusPill
          testID="emergency-number"
          tone={emergency.number ? 'ok' : 'caution'}
          icon={emergency.number ? 'safe' : 'alert'}
          label={emergency.number ? T.emergencyTest(emergency.number) : T.emergencyNone}
        />

        <Button
          testID="sim-reset"
          label={T.reset}
          variant="secondary"
          icon="undo"
          onPress={() => {
            applyDevCommand({ type: 'reset' });
            setReadReal(false);
            toast.show({ message: T.resetDone, tone: 'success' });
          }}
        />

        <SectionHeader title={T.links} />
        <AppText variant="caption" tone="text2" selectable>
          {'dom://dev/sim?gps=city-commute&speed=10\ndom://dev/crash?trace=simulated-lowside\ndom://dev/bots?n=4&route=isb-murree\ndom://dev/bot/2/fall-behind?m=1500\ndom://dev/reset'}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

function LocationReadout({ source }: { source: string }) {
  const { latest, status, count } = useCurrentLocation();
  const message = status === 'permission-denied' ? T.denied : status === 'unavailable' ? T.unavailable : status === 'ended' ? T.ended : !latest ? T.waiting : null;
  return (
    <Card variant="raised" testID="loc-readout">
      <AppText variant="caption" tone="text2">
        {T.source(source)}
      </AppText>
      {latest && (
        <>
          <HudNumber value={String(Math.round(Math.max(0, latest.speed) * 3.6))} unit="km/h" size="l" accessibilityLabel={`${Math.round(Math.max(0, latest.speed) * 3.6)} km/h`} />
          <AppText variant="caption" tone="text2" testID="loc-coords">
            {`${latest.lat.toFixed(5)}, ${latest.lng.toFixed(5)} · ±${Math.round(latest.acc)} m${latest.alt != null ? ` · ${Math.round(latest.alt)} m alt` : ''}`}
          </AppText>
          <AppText variant="caption" tone="text3" testID="loc-count">
            {T.fixes(count)}
          </AppText>
        </>
      )}
      {message && (
        <AppText variant="caption" tone={status === 'permission-denied' || status === 'unavailable' ? 'sosInk' : 'text2'}>
          {message}
        </AppText>
      )}
    </Card>
  );
}

function MotionReadout({ name }: { name: string }) {
  const { latest } = useCurrentMotion();
  const [peak, setPeak] = useState(0);
  const g = latest ? Math.hypot(latest.ax, latest.ay, latest.az) : 0;
  if (g > peak) setPeak(g);
  return (
    <Card variant="raised" testID="motion-readout">
      <AppText variant="caption" tone="text2">
        {T.playing(name)}
      </AppText>
      <AppText variant="label">{T.peakG(peak)}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  // top room so the SIMULATION badge never covers the title
  content: { padding: 16, paddingTop: 40, gap: 12, paddingBottom: 96 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
