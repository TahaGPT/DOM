/**
 * Create ride — Step 1 Map & route (F4.1). Map first, like a navigation app: the map fills the screen, a card on top
 * takes Start, optional Stops and Destination (type to search, or tap the map to drop the pin for the field you are
 * in), and a panel at the bottom shows the route and takes you on. Recognition over recall (N6): the route you are
 * building is always on the map, and every field says what it sets.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Keyboard, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, Icon, IconButton, StatusPill, blockedBy } from '@/design/components';
import { GlassScreen } from '@/design/glass';
import { useSession } from '@/features/auth/session';
import { bestKnownLocation } from '@/features/safety/incidentContext';
import { MAX_STOPS, stepReasons, useCreateRide } from '@/features/events/createStore';
import { reversePlace, searchPlaces } from '@/features/events/geocode';
import { MapPicker } from '@/features/events/MapPicker';
import { decodePolyline6, fetchRoute, formatDuration, formatKm } from '@/features/events/routing';
import type { LatLng, Place } from '@/features/events/types';

type Slot = { kind: 'meet' } | { kind: 'dest' } | { kind: 'stop'; i: number };
const sameSlot = (a: Slot, b: Slot) => a.kind === b.kind && (a.kind !== 'stop' || (b.kind === 'stop' && a.i === b.i));
const slotKey = (s: Slot) => (s.kind === 'stop' ? `stop-${s.i}` : s.kind);

/** the search card is about this tall: the map frames the route below it */
const CARD_PAD = 230;

export default function RouteStep() {
  const { t } = useTranslation();
  const { colors: c, space, radius, target, text, glass } = useTheme();
  const insets = useSafeAreaInsets();
  const uid = useSession((s) => s.userId);
  const { draft, set, resumable, editing, open, resume, discard } = useCreateRide();
  const [active, setActive] = useState<Slot>({ kind: 'meet' });
  const [addingStop, setAddingStop] = useState(false);
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  /** which stops+retry combination last failed to route (derived state: no setState at effect start) */
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [retry, setRetry] = useState(0);
  const searchSeq = useRef(0);

  // this is the first step: it opens the draft (and offers to resume an unfinished one)
  useEffect(() => {
    if (uid && !editing && useCreateRide.getState().uid !== uid) open(uid);
  }, [uid, editing, open]);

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

  // draw the route whenever start, destination or stops change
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

  const finish = () => {
    setFocused(false);
    setQuery('');
    setResults([]);
    Keyboard.dismiss();
  };

  const assign = (p: Place) => {
    if (active.kind === 'meet') {
      set({ meet: p });
      if (!draft.dest) setActive({ kind: 'dest' });
    } else if (active.kind === 'dest') {
      set({ dest: p });
    } else {
      const next = [...draft.waypoints];
      if (active.i < next.length) next[active.i] = p;
      else if (next.length < MAX_STOPS) next.push(p);
      set({ waypoints: next });
      setAddingStop(false);
      setActive({ kind: 'dest' });
    }
    finish();
  };

  const pickOnMap = async (p: LatLng) => assign({ ...p, label: (await reversePlace(p.lat, p.lng)) ?? t('events.create.droppedPin') });

  const clearSlot = (slot: Slot) => {
    if (slot.kind === 'meet') set({ meet: null });
    else if (slot.kind === 'dest') set({ dest: null });
    else if (slot.i < draft.waypoints.length) set({ waypoints: draft.waypoints.filter((_, j) => j !== slot.i) });
    else setAddingStop(false);
    if (slot.kind === 'stop') setActive({ kind: 'dest' });
    setQuery('');
    setResults([]);
  };

  const swap = () => set({ meet: draft.dest, dest: draft.meet, waypoints: [...draft.waypoints].reverse() });

  const addStop = () => {
    setAddingStop(true);
    setActive({ kind: 'stop', i: draft.waypoints.length });
    setQuery('');
  };

  const routeLine = useMemo(() => (draft.route ? decodePolyline6(draft.route.polyline) : null), [draft.route]);
  const reasons = stepReasons('route', draft);
  const here = bestKnownLocation();

  const rows: { slot: Slot; place: Place | null }[] = [
    { slot: { kind: 'meet' }, place: draft.meet },
    ...draft.waypoints.map((w, i) => ({ slot: { kind: 'stop', i } as Slot, place: w })),
    ...(addingStop ? [{ slot: { kind: 'stop', i: draft.waypoints.length } as Slot, place: null }] : []),
    { slot: { kind: 'dest' }, place: draft.dest },
  ];
  const stopCount = draft.waypoints.length + (addingStop ? 1 : 0);
  const card = glass?.solid ?? c.surface;
  const showYourLocation = focused && active.kind === 'meet' && query.trim() === '' && !!here;
  const showResults = focused && query.trim().length >= 2 && results.length > 0;

  const label = (s: Slot) => (s.kind === 'meet' ? t('events.create.startLabel') : s.kind === 'dest' ? t('events.create.endLabel') : t('events.create.stopLabel', { n: s.i + 1 }));
  const placeholder = (s: Slot) => (s.kind === 'meet' ? t('events.create.startPlaceholder') : s.kind === 'dest' ? t('events.create.endPlaceholder') : t('events.create.stopPlaceholder'));

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="create-route">
      <View style={{ flex: 1 }}>
        <MapPicker
          fill
          padTop={CARD_PAD}
          padBottom={190}
          controlsBottomOffset={20}
          meet={draft.meet}
          dest={draft.dest}
          waypoints={draft.waypoints}
          route={routeLine}
          userLoc={here}
          onPick={(p) => void pickOnMap(p)}
          testID="map-picker"
        />

        {/* the card: where from, which stops, where to */}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: space[2], left: space[3], right: space[3], gap: space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}>
            <IconButton
              testID="route-back"
              icon="chevron"
              accessibilityLabel={t('shell.back')}
              style={{ transform: [{ scaleX: I18nManager.isRTL ? 1 : -1 }], backgroundColor: card, borderWidth: 1, borderColor: c.borderStrong }}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
            <View style={{ flex: 1, backgroundColor: card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.borderStrong, borderTopColor: glass?.highlight ?? c.borderStrong, paddingStart: space[3], flexDirection: 'row', alignItems: 'center' }} testID="route-fields">
              <View style={{ flex: 1 }}>
                {rows.map(({ slot, place }, idx) => {
                  const isActive = sameSlot(slot, active);
                  const pending = slot.kind === 'stop' && !place;
                  const key = slotKey(slot);
                  return (
                    <View key={key} style={{ flexDirection: 'row', alignItems: 'center', minHeight: target.min, gap: space[3], borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: c.border }}>
                      {slot.kind === 'meet' ? (
                        <View accessible={false} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: c.text1 }} />
                      ) : slot.kind === 'dest' ? (
                        <View style={{ width: 14, alignItems: 'center' }}><Icon name="location" size={20} color={c.brandInk} /></View>
                      ) : (
                        <View accessible={false} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.text2 }} />
                      )}
                      <TextInput
                        testID={`place-search-${key}`}
                        accessibilityLabel={label(slot)}
                        value={isActive && focused ? query : place?.label ?? ''}
                        placeholder={placeholder(slot)}
                        placeholderTextColor={c.text3}
                        autoCorrect={false}
                        autoFocus={pending}
                        numberOfLines={1}
                        onFocus={() => {
                          setActive(slot);
                          setQuery('');
                          setResults([]);
                          setFocused(true);
                        }}
                        onBlur={() => setFocused(false)}
                        onChangeText={setQuery}
                        style={{ flex: 1, minHeight: target.min, color: c.text1, fontFamily: text.body.fontFamily, fontSize: text.body.fontSize, outlineWidth: 0 }}
                      />
                      {(place || pending) && (
                        <IconButton
                          testID={`clear-${key}`}
                          icon="close"
                          accessibilityLabel={slot.kind === 'stop' ? t('events.create.removeStop', { n: slot.i + 1 }) : t('events.create.clearField', { field: label(slot) })}
                                          onPress={() => clearSlot(slot)}
                        />
                      )}
                    </View>
                  );
                })}
              </View>
              <IconButton testID="route-swap" icon="swap" accessibilityLabel={t('events.create.swap')} onPress={swap} />
            </View>
          </View>

          {(showYourLocation || showResults) && (
            <View testID="search-results" style={{ marginStart: target.min + space[2], backgroundColor: card, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
              {showYourLocation && here && (
                <Pressable
                  testID="use-my-location"
                  accessibilityRole="button"
                  onPress={() => assign({ ...here, label: t('events.create.yourLocation') })}
                  style={{ minHeight: target.min, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[3] }}
                >
                  <Icon name="location" size={20} color={c.brandInk} />
                  <AppText variant="body">{t('events.create.yourLocation')}</AppText>
                </Pressable>
              )}
              {showResults &&
                results.map((r, i) => (
                  <Pressable
                    key={`${r.lat},${r.lng},${i}`}
                    testID={`search-result-${i}`}
                    accessibilityRole="button"
                    onPress={() => assign(r)}
                    style={{ minHeight: target.min, justifyContent: 'center', paddingHorizontal: space[3], paddingVertical: space[2], borderTopWidth: i === 0 && !showYourLocation ? 0 : 1, borderTopColor: c.border }}
                  >
                    <AppText variant="body" numberOfLines={2}>{r.label}</AppText>
                  </Pressable>
                ))}
            </View>
          )}
        </View>
      </View>

      {/* the panel: the route, Add stops, Next (hidden while typing, so the keyboard doesn't squeeze the map) */}
      {!focused && (
        <View style={{ backgroundColor: card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderTopWidth: 1, borderTopColor: glass?.highlight ?? c.border, padding: space[4], paddingBottom: Math.max(insets.bottom, space[4]), gap: space[3] }} testID="route-panel">
          {resumable && (
            <Card testID="resume-draft">
              <View style={{ gap: space[2] }}>
                <AppText variant="label">{t('events.create.resumeTitle')}</AppText>
                <View style={{ flexDirection: 'row', gap: space[2] }}>
                  <Button testID="resume-yes" label={t('events.create.resume')} pill onPress={resume} />
                  <Button testID="resume-no" label={t('events.create.startFresh')} variant="ghost" pill onPress={discard} />
                </View>
              </View>
            </Card>
          )}

          {routeState === 'drawing' && <StatusPill tone="info" icon="route" label={t('events.create.routeDrawing')} />}
          {draft.route && routeState !== 'drawing' && (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[2] }} testID="route-chips" accessible accessibilityLabel={t('events.create.routeSummary', { time: formatDuration(draft.route.durationS), distance: formatKm(draft.route.distanceM) })}>
              <AppText variant="h2" tone="okInk">{formatDuration(draft.route.durationS)}</AppText>
              <AppText variant="body" tone="text2">({formatKm(draft.route.distanceM)})</AppText>
              <Chip icon="bike" label={t('events.create.byMotorcycle')} />
            </View>
          )}
          {routeState === 'failed' && !draft.route && (
            <View style={{ gap: space[2] }} testID="route-failed">
              <StatusPill tone="caution" icon="alert" label={t('events.create.routeFailed')} />
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Button testID="route-retry" label={t('common.retry')} variant="secondary" pill onPress={() => setRetry((n) => n + 1)} />
                <Button testID="route-skip" label={t('events.create.publishWithout')} variant="ghost" pill onPress={() => set({ skipRoute: true, route: null })} />
              </View>
            </View>
          )}
          {!draft.route && routeState === 'idle' && (
            <AppText variant="caption" tone="text2">{draft.meet && !draft.dest ? t('events.create.noDestHint') : t('events.create.mapFirstHint')}</AppText>
          )}
          {touched && reasons.includes('meet') && <StatusPill tone="caution" icon="alert" label={t('events.create.reasons.meet')} />}

          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Button
              testID="add-stop"
              label={t('events.create.addStops')}
              accessibilityHint={t('events.create.addStopsHint', { max: MAX_STOPS })}
              variant="secondary"
              size="lg"
              pill
              icon="add"
              onPress={addStop}
              {...blockedBy(stopCount >= MAX_STOPS || addingStop ? t('events.create.maxStops', { max: MAX_STOPS }) : null)}
            />
            <View style={{ flex: 1 }}>
              <Button
                testID="route-next"
                label={t('common.next')}
                fullWidth
                size="lg"
                pill
                onPress={() => {
                  setTouched(true);
                  if (reasons.length === 0) router.push('/event/create/basics');
                }}
                {...blockedBy(touched && reasons.length ? reasons.map((r) => t(`events.create.reasons.${r}`)).join(' ') : null)}
              />
            </View>
          </View>
        </View>
      )}
    </GlassScreen>
  );
}
