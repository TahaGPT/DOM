/** Route planner (F7.6): start, destination and stops on the way; Fastest / Curvy / No highways; fuel stops from your bike's range. */
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, SectionHeader, SegmentedControl, TextField, blockedBy, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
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


const newId = () => `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export default function PlannerScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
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
    router.push('/event/create/basics');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="planner-screen">
      <Header title={t('planner.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
        <AppText variant="body" tone="text2">{t('planner.intro')}</AppText>

        <MapPicker
          meet={p.pts.start ? { ...p.pts.start } : null}
          dest={p.pts.dest ? { ...p.pts.dest } : null}
          waypoints={p.pts.vias.map((v) => ({ ...v }))}
          route={trip?.route.points ?? null}
          onPick={(pt) => p.addPoint({ ...pt, label: t('planner.pin') })}
          height={260}
          testID="planner-map"
        />
        <AppText variant="caption" tone="text2">{t('planner.mapHint')}</AppText>

        <Card style={{ gap: space[2] }} testID="planner-points">
          <AppText variant="label" testID="planner-start">{`${t('planner.start')}: ${label(p.pts.start, t('planner.notSet'))}`}</AppText>
          <AppText variant="label" testID="planner-dest">{`${t('planner.destination')}: ${label(p.pts.dest, t('planner.notSet'))}`}</AppText>
          {p.pts.vias.map((v, i) => (
            <View key={`${v.lat},${v.lng}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="body">{`${t('planner.via', { n: i + 1 })}: ${v.label}`}</AppText>
              <Button testID={`planner-remove-via-${i}`} label={t('planner.remove')} variant="ghost" size="md" onPress={() => p.removeVia(i)} />
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
            {here && !p.pts.start && <Button testID="planner-use-here" label={t('planner.useHere')} icon="location" variant="secondary" size="md" onPress={() => p.setStart({ ...here, label: t('planner.myLocation') })} />}
            <Button testID="planner-undo" label={t('planner.undo')} icon="undo" variant="ghost" size="md" {...blockedBy(p.canUndo ? null : t('planner.nothingToUndo'))} onPress={p.undo} />
            <Button testID="planner-clear" label={t('planner.clear')} variant="ghost" size="md" onPress={p.clear} />
          </View>
        </Card>

        <TextField testID="planner-search" label={t('planner.search')} value={query} onChangeText={setQuery} helper={p.pts.vias.length >= MAX_VIAS ? t('planner.maxVias', { max: MAX_VIAS }) : t('planner.searchHelp')} autoCorrect={false} />
        {q.length >= 2 && results.map((pl) => <Button key={`${pl.lat},${pl.lng}`} testID="planner-result" label={pl.label} variant="ghost" size="md" onPress={() => pick(pl)} />)}

        <SectionHeader title={t('planner.profile')} />
        <SegmentedControl<Profile> testID="planner-profile" accessibilityLabel={t('planner.profile')} value={p.profile} onChange={p.setProfile} options={PROFILES.map((x) => ({ value: x, label: t(`planner.profiles.${x}`) }))} />
        <AppText variant="caption" tone="text2">{t(`planner.profileHelp.${p.profile}`)}</AppText>

        <SegmentedControl<'full' | 'half'> testID="planner-tank" accessibilityLabel={t('planner.startWith')} value={p.startFull ? 'full' : 'half'} onChange={(v) => p.setStartFull(v === 'full')} options={[{ value: 'full', label: t('planner.fullTank') }, { value: 'half', label: t('planner.halfTank') }]} />

        <Button testID="planner-plan" label={t('planner.plan')} icon="route" size="lg" fullWidth loading={p.state === 'planning'} {...blockedBy(p.canPlan ? null : t('planner.needTwo'))} onPress={() => void p.run()} />
        {p.state === 'error' && <AppText variant="body" tone="sosInk" testID="planner-error" accessibilityRole="alert">{p.error === 'no_route' ? t('planner.noRoute') : t('planner.offline')}</AppText>}

        {trip && p.state === 'ready' && (
          <>
            <PlanResult trip={trip} range={p.range} />
            <View style={{ gap: space[2] }}>
              <Button testID="planner-save" label={t('planner.save')} variant="secondary" fullWidth onPress={save} />
              <Button testID="planner-download" label={pack ? t('planner.downloading', { pct: Math.round((pack.done / pack.total) * 100) }) : t('planner.download')} icon="offline" variant="secondary" fullWidth loading={!!pack} onPress={() => void download()} />
              {packDone && <AppText variant="caption" tone="okInk" testID="planner-pack-done">{packDone}</AppText>}
              <AppText variant="caption" tone="text3">{t('planner.packNote')}</AppText>
              <Button testID="planner-ride" label={t('planner.useForRide')} icon="convoy" variant="secondary" fullWidth onPress={useForRide} />
              <Button testID="planner-gpx-export" label={t('planner.exportGpx')} variant="ghost" fullWidth onPress={() => void exportGpx()} />
            </View>
          </>
        )}

        <Button testID="planner-gpx-toggle" label={t('planner.importGpx')} variant="ghost" fullWidth onPress={() => setShowGpx((v) => !v)} />
        {showGpx && (
          <Card style={{ gap: space[2] }}>
            <TextField testID="planner-gpx-text" label={t('planner.gpxPaste')} value={gpxText} onChangeText={setGpxText} multiline numberOfLines={5} autoCapitalize="none" autoCorrect={false} />
            <Button testID="planner-gpx-import" label={t('planner.import')} variant="secondary" {...blockedBy(gpxText.trim() ? null : t('planner.gpxEmpty'))} onPress={() => void importGpx()} />
          </Card>
        )}

        <Button testID="planner-open-saved" label={t('planner.openSaved')} icon="route" variant="ghost" fullWidth onPress={() => router.push('/planner/saved')} />
      </ScrollView>
    </SafeAreaView>
  );
}
