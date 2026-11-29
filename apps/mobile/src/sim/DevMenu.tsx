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
import { AppText, Button, Card, Chip, HudNumber, Icon, SectionHeader, SegmentedControl, StatusPill, SwitchRow, useToast } from '@/design/components';
import { applyDevCommand } from './commands';
import { GPS_FIXTURE_NAMES, SENSOR_FIXTURE_NAMES } from './devLinks';
import { DEV_TEXT as T, FIXTURE_LABELS } from './devText';
import { useCurrentLocation, useCurrentMotion } from './sensors';
import { useSim } from './simStore';

const SPEEDS = ['1', '5', '10', '20'] as const;
const BOT_COUNTS = ['0', '2', '4', '6'] as const;

export function DevMenu() {
  const sim = useSim();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const [readReal, setReadReal] = useState(false);
  const loc = sim.location;
  const replaying = loc.mode === 'replay';
  const simulating = replaying || sim.motion.mode === 'replay' || sim.bots.running;
  const emergency = emergencyNumber('rescue');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="sim-menu">
      <ScrollView
        contentContainerStyle={{
          padding: space[4],
          paddingTop: space[10], // Reserve space for the floating SIM badge.
          paddingBottom: space[12],
          gap: space[2],
        }}
      >
        <Card variant="glow" testID="sim-hero">
          <View style={{ gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: space[4],
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.brandTint,
                }}
              >
                <Icon name="route" size={26} color={c.brandInk} />
              </View>
              <AppText variant="h1" accessibilityRole="header" style={{ flex: 1 }}>
                {T.title}
              </AppText>
            </View>
            <AppText variant="body" tone="text2">
              {T.intro}
            </AppText>
            <StatusPill
              tone={simulating ? 'caution' : 'ok'}
              icon={simulating ? 'live' : 'check'}
              label={simulating ? T.badge : T.real}
            />
          </View>
        </Card>

        <SectionHeader title={T.location} />
        <Card variant="raised">
          <View style={{ gap: space[3] }}>
            <SegmentedControl<'real' | 'replay'>
              testID="loc-mode"
              accessibilityLabel={T.location}
              value={loc.mode}
              onChange={(m) =>
                applyDevCommand(m === 'real' ? { type: 'gps-real' } : { type: 'gps', fixture: 'city-commute', speed: 10, loop: false })
              }
              options={[{ value: 'real', label: T.real }, { value: 'replay', label: T.replay }]}
            />
            {replaying && (
              <>
                <View style={[styles.wrap, { gap: space[2] }]}>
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
            {replaying || readReal ? null : (
              <Button testID="read-real" label={T.live} variant="secondary" icon="location" onPress={() => setReadReal(true)} />
            )}
          </View>
        </Card>
        {replaying || readReal ? (
          <LocationReadout source={replaying ? `${T.replay} · ${FIXTURE_LABELS[loc.fixture] ?? loc.fixture} · ${loc.speed}×` : T.real} />
        ) : null}

        <SectionHeader title={T.motion} />
        <Card variant="raised">
          <View style={{ gap: space[3] }}>
            <AppText variant="caption" tone="text2">
              {T.motionHint}
            </AppText>
            <View style={[styles.wrap, { gap: space[2] }]}>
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
          </View>
        </Card>
        {sim.motion.mode === 'replay' ? <MotionReadout name={FIXTURE_LABELS[sim.motion.fixture] ?? sim.motion.fixture} /> : null}

        <SectionHeader title={T.bots} />
        <Card variant="raised">
          <View style={{ gap: space[3] }}>
            <AppText variant="caption" tone="text2">
              {T.botsHint}
            </AppText>
            <SegmentedControl
              testID="bot-count"
              accessibilityLabel={T.botCount}
              value={String(sim.bots.count) as (typeof BOT_COUNTS)[number]}
              onChange={(n) => applyDevCommand({ type: 'bots', n: Number(n), route: 'isb-murree' })}
              options={BOT_COUNTS.map((n) => ({ value: n, label: n }))}
            />
          </View>
        </Card>
        {sim.bots.states.map((b) => (
          <Card key={b.id} testID={`bot-${b.id}`}>
            <AppText variant="label">{b.name}</AppText>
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
            </View>
          </Card>
        ))}

        <SectionHeader title={T.emergency} />
        <Card variant="raised">
          <StatusPill
            testID="emergency-number"
            tone={emergency.number ? 'ok' : 'caution'}
            icon={emergency.number ? 'safe' : 'alert'}
            label={emergency.number ? T.emergencyTest(emergency.number) : T.emergencyNone}
          />
        </Card>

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
        <Card variant="raised">
          <AppText variant="caption" tone="text2" selectable>
            {'dom://dev/sim?gps=city-commute&speed=10\ndom://dev/crash?trace=simulated-lowside\ndom://dev/bots?n=4&route=isb-murree\ndom://dev/bot/2/fall-behind?m=1500\ndom://dev/reset'}
          </AppText>
        </Card>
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
