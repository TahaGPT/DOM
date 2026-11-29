/** Create ride — Step 2 Meet & route (F4.1): pin or search the meeting point, optional destination and stops, route. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Chip, SegmentedControl, StatusPill, TextField, blockedBy } from '@/design/components';
import { bestKnownLocation } from '@/features/safety/incidentContext';
import { MAX_STOPS, stepReasons, useCreateRide } from '@/features/events/createStore';
import { reversePlace, searchPlaces } from '@/features/events/geocode';
import { MapPicker } from '@/features/events/MapPicker';
import { decodePolyline6, fetchRoute, formatDuration, formatKm } from '@/features/events/routing';
import type { LatLng, Place } from '@/features/events/types';
import { WizardFrame } from '@/features/events/WizardFrame';

type Mode = 'meet' | 'dest' | 'stop';

export default function RouteStep() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const { draft, set } = useCreateRide();
  const [mode, setMode] = useState<Mode>(draft.meet ? 'dest' : 'meet');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  /** which stops+retry combination last failed to route (derived state: no setState at effect start) */
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [retry, setRetry] = useState(0);
  const searchSeq = useRef(0);

  // search as you type (debounced); stale responses are ignored
  useEffect(() => {
    const seq = ++searchSeq.current;
    if (query.trim().length < 2) return;
    const timer = setTimeout(() => {
      void searchPlaces(query, draft.meet ?? bestKnownLocation())
        .then((r) => seq === searchSeq.current && setResults(r))
        .catch(() => seq === searchSeq.current && setResults([]));
    }, 350);
    return () => clearTimeout(timer);
  }, [query, draft.meet]);

  // draw the route whenever meeting point, destination or stops change
  const stopsKey = JSON.stringify([draft.meet, draft.waypoints, draft.dest]);
  const attemptKey = `${stopsKey}#${retry}`;
  const needsRoute = !!draft.meet && !!draft.dest && !draft.route;
  const routeState: 'idle' | 'drawing' | 'failed' = !needsRoute ? 'idle' : failedKey === attemptKey ? 'failed' : 'drawing';
  useEffect(() => {
    if (!draft.meet || !draft.dest || draft.route) return;
    let alive = true;
    const key = attemptKey;
    fetchRoute([draft.meet, ...draft.waypoints, draft.dest])
      .then((route) => {
        if (alive) set({ route, skipRoute: false });
      })
      .catch(() => alive && setFailedKey(key));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey, retry]);

  const place = async (p: LatLng, label?: string) => {
    const named: Place = { ...p, label: label ?? (await reversePlace(p.lat, p.lng)) ?? t('events.create.droppedPin') };
    if (mode === 'meet') {
      set({ meet: named });
      setMode('dest');
    } else if (mode === 'dest') set({ dest: named });
    else if (draft.waypoints.length < MAX_STOPS) set({ waypoints: [...draft.waypoints, named] });
    setQuery('');
    setResults([]);
  };

  const routeLine = useMemo(() => (draft.route ? decodePolyline6(draft.route.polyline) : null), [draft.route]);
  const reasons = stepReasons('route', draft);

  return (
    <WizardFrame
      step={2}
      title={t('events.create.routeTitle')}
      testID="create-route"
      footer={
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <Button testID="route-back" label={t('common.back')} variant="ghost" onPress={() => router.back()} />
          <View style={{ flex: 1 }}>
            <Button
              testID="route-next"
              label={t('common.next')}
              fullWidth
              size="lg"
              onPress={() => {
                setTouched(true);
                if (reasons.length === 0) router.push('/event/create/details');
              }}
              {...blockedBy(touched && reasons.length ? reasons.map((r) => t(`events.create.reasons.${r}`)).join(' ') : null)}
            />
          </View>
        </View>
      }
    >
      <SegmentedControl<Mode>
        testID="pin-mode"
        accessibilityLabel={t('events.create.pinMode')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'meet', label: t('events.create.modeMeet') },
          { value: 'dest', label: t('events.create.modeDest') },
          { value: 'stop', label: t('events.create.modeStop') },
        ]}
      />
      <TextField
        testID="place-search"
        label={t(`events.create.search.${mode}`)}
        helper={t('events.create.searchHelper')}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
      />
      {query.trim().length >= 2 && results.length > 0 && (
        <View style={{ gap: space[1] }} testID="search-results">
          {results.map((r, i) => (
            <Pressable key={`${r.lat},${r.lng},${i}`} testID={`search-result-${i}`} accessibilityRole="button" onPress={() => void place(r, r.label)} style={{ paddingVertical: space[3] }}>
              <AppText variant="body">{r.label}</AppText>
            </Pressable>
          ))}
        </View>
      )}
      {mode === 'meet' && (
        <Button
          testID="use-my-location"
          label={t('events.create.useMyLocation')}
          variant="secondary"
          icon="location"
          onPress={() => {
            const here = bestKnownLocation();
            if (here) void place(here);
          }}
        />
      )}
      <MapPicker meet={draft.meet} dest={draft.dest} waypoints={draft.waypoints} route={routeLine} onPick={(p) => void place(p)} testID="map-picker" />
      <AppText variant="caption" tone="text3">{t('events.create.mapHint')}</AppText>

      {touched && reasons.includes('meet') && <StatusPill tone="caution" icon="alert" label={t('events.create.reasons.meet')} />}

      {draft.meet && (
        <TextField
          testID="meet-label"
          label={t('events.create.meetName')}
          value={draft.meet.label}
          maxLength={120}
          onChangeText={(v) => set({ meet: { ...draft.meet!, label: v }, route: draft.route })}
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {draft.dest && <Chip testID="dest-chip" icon="close" label={t('events.create.destChip', { place: draft.dest.label })} onPress={() => set({ dest: null, waypoints: [] })} />}
        {draft.waypoints.map((w, i) => (
          <Chip key={`${w.lat},${w.lng}`} testID={`stop-chip-${i}`} icon="close" label={t('events.create.stopChip', { n: i + 1, place: w.label })} onPress={() => set({ waypoints: draft.waypoints.filter((_, j) => j !== i) })} />
        ))}
      </View>

      {routeState === 'drawing' && <StatusPill tone="info" icon="route" label={t('events.create.routeDrawing')} />}
      {draft.route && routeState !== 'drawing' && (
        <View style={{ flexDirection: 'row', gap: space[2] }} testID="route-chips">
          <Chip icon="route" label={formatKm(draft.route.distanceM)} />
          <Chip icon="bike" label={formatDuration(draft.route.durationS)} />
        </View>
      )}
      {routeState === 'failed' && !draft.route && (
        <View style={{ gap: space[2] }} testID="route-failed">
          <StatusPill tone="caution" icon="alert" label={t('events.create.routeFailed')} />
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Button testID="route-retry" label={t('common.retry')} variant="secondary" onPress={() => setRetry((n) => n + 1)} />
            <Button testID="route-skip" label={t('events.create.publishWithout')} variant="ghost" onPress={() => set({ skipRoute: true, route: null })} />
          </View>
        </View>
      )}
      {!draft.dest && draft.meet && <AppText variant="caption" tone="text3">{t('events.create.noDestHint')}</AppText>}
    </WizardFrame>
  );
}
