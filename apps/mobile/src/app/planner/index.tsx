/**
 * Route planner (F7.6) — Strava Maps Explorer & Route Builder layout:
 * full-bleed dark/satellite/hybrid map with glowing DOM Orange route pattern,
 * floating top search capsule + bookmark trigger + horizontal filter chips,
 * right-edge Layers / 3D / Recenter / Pin buttons, and floating bottom route card.
 */
import { useEffect, useRef, useState } from 'react';
import { I18nManager, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  Icon,
  IconButton,
  PressableX,
  SegmentedControl,
  TextField,
  blockedBy,
  useToast,
} from '@/design/components';
import { useSession } from '@/features/auth/session';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { MapPicker } from '@/features/events/MapPicker';
import { searchPlaces } from '@/features/events/geocode';
import { useCreateRide } from '@/features/events/createStore';
import { encodePolyline6 } from '@/features/events/routing';
import type { Place } from '@/features/events/types';
import { bestKnownLocation } from '@/features/safety/incidentContext';
import { PlanResult } from '@/features/planner/PlanResult';
import { usePlanner, MAX_VIAS, type Stop } from '@/features/planner/usePlanner';
import { PROFILES, type Profile } from '@/features/planner/profiles';
import { routeToGpx, parseGpx } from '@/features/planner/gpx';
import { buildPack, formatBytes } from '@/features/planner/offlinePacks';
import { fetchPoisInBox } from '@/features/planner/api';
import { pointsOfSaved, saveRoute } from '@/features/planner/savedRoutes';
import { resample } from '@/features/planner/geo';
import { takeForPlanner } from '@/features/planner/inbox';
import { GlassScreen } from '@/design/glass';

const newId = () => `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export default function PlannerScreen() {
  const { t } = useTranslation();
  const { colors: c, space, radius, glass, target, text } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const uid = useSession((s) => s.userId);
  const bike = useActiveBike();
  const p = usePlanner(bike);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [gpxText, setGpxText] = useState('');
  const [showGpx, setShowGpx] = useState(false);
  const [pack, setPack] = useState<{ done: number; total: number } | null>(null);
  const [packDone, setPackDone] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState(false);
  const trip = p.trip;
  const q = query.trim();

  // a route opened from the saved list is planned for fuel stops again with this bike's range
  useEffect(() => {
    const r = takeForPlanner();
    if (r) void p.loadRoute(pointsOfSaved(r), r.stops.map((s, i) => ({ ...s, label: i === 0 ? r.name.split(' → ')[0] ?? r.name : r.name.split(' → ').at(-1) ?? r.name })));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- picks up the chosen route once, when the screen opens
  }, []);

  // search a place as you type, after a pause; an older answer never replaces a newer one
  useEffect(() => {
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchPlaces(q, bestKnownLocation()).then((r) => { if (!cancelled) setResults(r); }).catch(() => { if (!cancelled) setResults([]); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q]);

  const here = bestKnownLocation();
  const label = (s: Stop | null, empty: string) => (s ? s.label : empty);
  const title = `${p.pts.start?.label ?? ''} → ${p.pts.dest?.label ?? ''}`;
  const routeBusy = useRef(false);

  const pick = (pl: Place) => { p.addPoint({ lat: pl.lat, lng: pl.lng, label: pl.label }); setQuery(''); setResults([]); };

  async function download() {
    if (!trip || routeBusy.current) return;
    routeBusy.current = true;
    setPackDone(null);
    setPack({ done: 0, total: 1 });
    try {
      const meta = await buildPack({ id: newId(), name: title.trim() || t('planner.untitled'), route: trip.route.points, distanceM: trip.route.distanceM, fetchBox: (b) => fetchPoisInBox(b, null), onProgress: (done, total) => setPack({ done, total }) });
      setPackDone(t('planner.packReady', { size: formatBytes(meta.bytes), count: meta.poiCount }));
    } catch {
      toast.show({ message: t('planner.packFailed'), tone: 'error' });
    } finally {
      setPack(null);
      routeBusy.current = false;
    }
  }

  function save() {
    if (!trip) return;
    saveRoute({ id: newId(), name: title.trim() || t('planner.untitled'), profile: p.profile, stops: p.stopsInOrder, points: resample(trip.route.points, 100), distanceM: trip.route.distanceM, durationS: trip.route.durationS });
    toast.show({ message: t('planner.saved'), tone: 'success', action: { label: t('planner.openSaved'), onPress: () => router.push('/planner/saved') } });
  }

  async function exportGpx() {
    if (!trip) return;
    try { await Share.share({ message: routeToGpx(title.trim() || 'DOM route', trip.route.points), title: 'route.gpx' }); } catch { /* the rider closed the share sheet */ }
  }

  async function importGpx() {
    const g = parseGpx(gpxText);
    if (g.points.length < 2) return toast.show({ message: t('planner.gpxBad'), tone: 'error' });
    const ends: Stop[] = [{ ...g.points[0]!, label: g.name ?? t('planner.gpxStart') }, { ...g.points.at(-1)!, label: g.name ?? t('planner.gpxEnd') }];
    await p.loadRoute(g.points, ends);
    setGpxText('');
    setShowGpx(false);
  }

  function useForRide() {
    if (!trip || !uid || !p.pts.start || !p.pts.dest) return;
    useCreateRide.getState().open(uid);
    useCreateRide.getState().set({
      meet: { lat: p.pts.start.lat, lng: p.pts.start.lng, label: p.pts.start.label },
      dest: { lat: p.pts.dest.lat, lng: p.pts.dest.lng, label: p.pts.dest.label },
      waypoints: p.pts.vias.map((v) => ({ lat: v.lat, lng: v.lng, label: v.label })),
      route: { polyline: encodePolyline6(resample(trip.route.points, 100)), distanceM: trip.route.distanceM, durationS: trip.route.durationS },
    });
    router.push('/event/create/route');
  }

  const previewRoute = trip?.route.points ?? (p.pts.start && p.pts.dest ? [p.pts.start, ...p.pts.vias, p.pts.dest] : null);
  const sheetBg = glass?.active ? glass.solid : c.surface2;

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="planner-screen">
      <View style={styles.flex}>
        {/* Full-screen Strava dark/satellite/hybrid map with glowing orange route pattern */}
        <MapPicker
          fill
          padTop={148}
          padBottom={trip && p.state === 'ready' ? 270 : 190}
          controlsBottomOffset={trip && p.state === 'ready' ? 290 : 210}
          meet={p.pts.start ? { ...p.pts.start } : null}
          dest={p.pts.dest ? { ...p.pts.dest } : null}
          waypoints={p.pts.vias.map((v) => ({ ...v }))}
          route={previewRoute}
          userLoc={here}
          pinActive={pinMode}
          onPinAction={() => setPinMode((v) => !v)}
          onPick={(pt) => {
            p.addPoint({ ...pt, label: t('planner.pin') });
            setPinMode(false);
          }}
          testID="planner-map"
        />

        {/* Floating top search capsule + horizontal filter pills */}
        <View pointerEvents="box-none" style={[styles.topOverlay, { paddingTop: space[2], paddingHorizontal: space[3], gap: space[2] }]}>
          <View style={[styles.searchRow, { gap: space[2] }]}>
            <IconButton
              testID="planner-back"
              icon="chevron"
              accessibilityLabel={t('shell.back')}
              style={{
                transform: [{ scaleX: I18nManager.isRTL ? 1 : -1 }],
                backgroundColor: sheetBg,
                borderWidth: 1,
                borderColor: c.borderStrong,
              }}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />

            <View
              style={[
                styles.searchCapsule,
                {
                  backgroundColor: sheetBg,
                  borderColor: c.borderStrong,
                  borderTopColor: glass?.highlight ?? c.borderStrong,
                  borderRadius: radius.pill,
                  paddingStart: space[3],
                  paddingEnd: space[2],
                },
              ]}
            >
              <View style={[styles.profileBadge, { borderEndColor: c.border, paddingEnd: space[2] }]}>
                <Icon name="bike" size={18} color={c.brandInk} />
              </View>
              <TextInput
                testID="planner-search"
                accessibilityLabel={t('planner.search')}
                accessibilityHint={p.pts.vias.length >= MAX_VIAS ? t('planner.maxVias', { max: MAX_VIAS }) : t('planner.searchHelp')}
                value={query}
                onChangeText={setQuery}
                placeholder={t('planner.searchPlaceholder')}
                placeholderTextColor={c.text3}
                autoCorrect={false}
                style={[styles.searchInput, { color: c.text1, fontFamily: text.body.fontFamily, fontSize: text.body.fontSize }]}
              />
              {q.length > 0 ? (
                <IconButton
                  icon="close"
                  accessibilityLabel={t('common.cancel')}
                  onPress={() => { setQuery(''); setResults([]); }}
                />
              ) : null}
              <PressableX
                testID="planner-open-saved"
                accessibilityRole="button"
                accessibilityLabel={t('planner.openSaved')}
                onPress={() => router.push('/planner/saved')}
                style={[styles.savedBtn, { borderStartColor: c.border, paddingStart: space[2] }]}
              >
                <Icon name="bookmark" size={18} color={c.text1} />
                <AppText variant="caption" tone="text1" style={styles.savedBtnText}>
                  {t('planner.savedShort')}
                </AppText>
              </PressableX>
            </View>
          </View>

          {/* Search suggestions dropdown directly under the search capsule */}
          {q.length >= 2 && results.length > 0 ? (
            <View
              style={[
                styles.resultsCard,
                {
                  backgroundColor: sheetBg,
                  borderColor: c.borderStrong,
                  borderRadius: radius.md,
                  marginStart: target.min + space[2],
                },
              ]}
            >
              {results.map((pl, idx) => (
                <View key={`${pl.lat},${pl.lng}`} style={idx > 0 ? { borderTopWidth: 1, borderTopColor: c.border } : undefined}>
                  <Button
                    testID="planner-result"
                    label={pl.label}
                    variant="ghost"
                    size="md"
                    fullWidth
                    onPress={() => pick(pl)}
                  />
                </View>
              ))}
            </View>
          ) : null}

          {/* Horizontal floating Strava-style route filter pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space[2], paddingEnd: space[6] }}
          >
            <View accessibilityRole="radiogroup" accessibilityLabel={t('planner.profile')} style={[styles.chipRow, { gap: space[2] }]} testID="planner-profile">
              {PROFILES.map((prof) => {
                const selected = p.profile === prof;
                return (
                  <Chip
                    key={prof}
                    label={t(`planner.profiles.${prof}`)}
                    icon={prof === 'curvy' ? 'route' : undefined}
                    selected={selected}
                    onPress={() => p.setProfile(prof as Profile)}
                  />
                );
              })}
            </View>

            <Chip
              label={p.startFull ? t('planner.fullTank') : t('planner.halfTank')}
              icon="fuel"
              selected={!p.startFull}
              onPress={() => p.setStartFull(!p.startFull)}
            />

            <Chip
              label={t('planner.importGpx')}
              icon="add"
              selected={showGpx}
              onPress={() => setShowGpx((v) => !v)}
              testID="planner-gpx-toggle"
            />
          </ScrollView>
        </View>

        {/* Bottom floating Strava Route Builder / Summary Sheet */}
        <View
          style={[
            styles.bottomSheet,
            {
              backgroundColor: sheetBg,
              borderColor: c.borderStrong,
              borderTopColor: glass?.highlight ?? c.borderStrong,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              paddingBottom: Math.max(insets.bottom, space[3]),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: c.borderStrong }]} accessible={false} />

          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: space[2], gap: space[3] }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Compact route endpoints card */}
            <View style={{ gap: space[1] }} testID="planner-points">
              <View style={styles.endpointsHeader}>
                <View style={[styles.endpointsText, { gap: 2 }]}>
                  <AppText variant="label" testID="planner-start" numberOfLines={1}>
                    {`${t('planner.start')}: ${label(p.pts.start, t('planner.notSet'))}`}
                  </AppText>
                  <AppText variant="label" tone="text2" testID="planner-dest" numberOfLines={1}>
                    {`${t('planner.destination')}: ${label(p.pts.dest, t('planner.notSet'))}`}
                  </AppText>
                </View>

                <View style={styles.endpointTools}>
                  <IconButton
                    testID="planner-undo"
                    icon="undo"
                    accessibilityLabel={t('planner.undo')}
                    {...blockedBy(p.canUndo ? null : t('planner.nothingToUndo'))}
                    onPress={p.undo}
                  />
                  {p.pts.start || p.pts.dest ? (
                    <Button testID="planner-clear" label={t('planner.clear')} variant="ghost" size="md" pill onPress={p.clear} />
                  ) : null}
                </View>
              </View>

              {p.pts.vias.map((v, i) => (
                <View key={`${v.lat},${v.lng}`} style={styles.viaRow}>
                  <AppText variant="caption" tone="text2" style={styles.flex} numberOfLines={1}>
                    {`${t('planner.via', { n: i + 1 })}: ${v.label}`}
                  </AppText>
                  <Button testID={`planner-remove-via-${i}`} label={t('planner.remove')} variant="ghost" size="md" pill onPress={() => p.removeVia(i)} />
                </View>
              ))}

              <View style={[styles.quickRow, { gap: space[2] }]}>
                {here && !p.pts.start ? (
                  <Button
                    testID="planner-use-here"
                    label={t('planner.useHere')}
                    icon="locate"
                    variant="secondary"
                    size="md"
                    pill
                    onPress={() => p.setStart({ ...here, label: t('planner.myLocation') })}
                  />
                ) : null}
                <View style={styles.tankSegWrap}>
                  <SegmentedControl<'full' | 'half'>
                    testID="planner-tank"
                    accessibilityLabel={t('planner.startWith')}
                    value={p.startFull ? 'full' : 'half'}
                    onChange={(v) => p.setStartFull(v === 'full')}
                    options={[
                      { value: 'full', label: t('planner.fullTank') },
                      { value: 'half', label: t('planner.halfTank') },
                    ]}
                  />
                </View>
              </View>
            </View>

            {showGpx ? (
              <Card style={{ gap: space[2] }}>
                <TextField
                  testID="planner-gpx-text"
                  label={t('planner.gpxPaste')}
                  value={gpxText}
                  onChangeText={setGpxText}
                  multiline
                  numberOfLines={4}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Button
                  testID="planner-gpx-import"
                  label={t('planner.import')}
                  variant="secondary"
                  pill
                  {...blockedBy(gpxText.trim() ? null : t('planner.gpxEmpty'))}
                  onPress={() => void importGpx()}
                />
              </Card>
            ) : null}

            {p.state === 'error' ? (
              <AppText variant="body" tone="sosInk" testID="planner-error" accessibilityRole="alert">
                {p.error === 'no_route' ? t('planner.noRoute') : t('planner.offline')}
              </AppText>
            ) : null}

            <Button
              testID="planner-plan"
              label={t('planner.plan')}
              icon="route"
              size="lg"
              pill
              fullWidth
              loading={p.state === 'planning'}
              {...blockedBy(p.canPlan ? null : t('planner.needTwo'))}
              onPress={() => void p.run()}
            />

            {trip && p.state === 'ready' ? (
              <>
                <PlanResult trip={trip} range={p.range} />
                <Card style={{ gap: space[2] }}>
                  <View style={[styles.actionGrid, { gap: space[2] }]}>
                    <View style={styles.flex}>
                      <Button testID="planner-save" label={t('planner.save')} variant="secondary" pill fullWidth onPress={save} />
                    </View>
                    <View style={styles.flex}>
                      <Button
                        testID="planner-download"
                        label={pack ? t('planner.downloading', { pct: Math.round((pack.done / pack.total) * 100) }) : t('planner.download')}
                        icon="offline"
                        variant="secondary"
                        pill
                        fullWidth
                        loading={!!pack}
                        onPress={() => void download()}
                      />
                    </View>
                  </View>
                  {packDone ? <AppText variant="caption" tone="okInk" testID="planner-pack-done">{packDone}</AppText> : null}
                  <AppText variant="caption" tone="text3">{t('planner.packNote')}</AppText>
                  <Divider />
                  <View style={[styles.actionGrid, { gap: space[2] }]}>
                    <View style={styles.flex}>
                      <Button testID="planner-ride" label={t('planner.useForRide')} icon="convoy" variant="primary" pill fullWidth onPress={useForRide} />
                    </View>
                    <Button testID="planner-gpx-export" label={t('planner.exportGpx')} variant="ghost" pill onPress={() => void exportGpx()} />
                  </View>
                </Card>
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </GlassScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchCapsule: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileBadge: {
    borderEndWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    outlineWidth: 0,
  },
  savedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderStartWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  savedBtnText: {
    fontWeight: '600',
  },
  resultsCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 8,
    maxHeight: '52%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
  sheetScroll: {
    flexGrow: 0,
  },
  endpointsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  endpointsText: {
    flex: 1,
  },
  endpointTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  tankSegWrap: {
    flex: 1,
    minWidth: 180,
  },
  actionGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
});
