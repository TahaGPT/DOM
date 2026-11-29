/**
 * F4.1 Step 2 — Meet & Route:
 *   - Persistent SummaryCard
 *   - Meeting point search + quick preset pins (reverse-geocoded, editable name)
 *   - Destination search + optional waypoints (max 5)
 *   - Valhalla motorcycle routing with distance/ETA chips + recoverable fallback
 *   - Skip route option (for breadcrumb mode in F4.5)
 */
import { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Divider, SectionHeader, Switch, TextField } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { SummaryCard } from '@/features/events/SummaryCard';
import { useEventCreateStore, validateRouteStep } from '@/features/events/createStore';
import {
  fetchMotorcycleRoute,
  MAX_WAYPOINTS,
  searchPlaces,
  type PlaceResult,
} from '@/features/events/routing';

const QUICK_MEETS: PlaceResult[] = [
  { name: 'Shell Zero Point, Islamabad', lat: 33.6938, lng: 73.0652 },
  { name: 'Daman-e-Koh Parking, Islamabad', lat: 33.7392, lng: 73.0556 },
  { name: 'Liberty Roundabout, Lahore', lat: 31.5112, lng: 74.3422 },
  { name: 'Sea View McDonald’s, Karachi', lat: 24.7937, lng: 67.0329 },
];

export default function EventCreateRouteScreen() {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const draft = useEventCreateStore((s) => s.draft);
  const patchDraft = useEventCreateStore((s) => s.patchDraft);

  const [meetQuery, setMeetQuery] = useState('');
  const [meetResults, setMeetResults] = useState<PlaceResult[]>([]);
  const [destQuery, setDestQuery] = useState('');
  const [destResults, setDestResults] = useState<PlaceResult[]>([]);
  const [stopQuery, setStopQuery] = useState('');
  const [stopResults, setStopResults] = useState<PlaceResult[]>([]);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [routeError, setRouteError] = useState(false);

  const runSearch = async (q: string, setter: (r: PlaceResult[]) => void) => {
    const res = await searchPlaces(q);
    setter(res);
  };

  const recalculateRoute = async (
    meetLat: number | null,
    meetLng: number | null,
    destLat: number | null,
    destLng: number | null,
    waypoints = draft.waypoints,
  ) => {
    if (meetLat === null || meetLng === null || destLat === null || destLng === null) return;
    setRoutingBusy(true);
    setRouteError(false);
    const res = await fetchMotorcycleRoute({
      meet: { lat: meetLat, lng: meetLng },
      dest: { lat: destLat, lng: destLng },
      waypoints,
    });
    setRoutingBusy(false);
    if (res.ok) {
      patchDraft({
        routePolyline: res.polyline6,
        distanceM: res.distanceM,
        durationS: res.durationS,
        skipRoute: false,
      });
    } else {
      setRouteError(true);
    }
  };

  const selectMeet = (place: PlaceResult) => {
    patchDraft({ meetLat: place.lat, meetLng: place.lng, meetName: place.name });
    setMeetResults([]);
    void recalculateRoute(place.lat, place.lng, draft.destLat, draft.destLng);
  };

  const selectDest = (place: PlaceResult) => {
    patchDraft({ destLat: place.lat, destLng: place.lng, destName: place.name });
    setDestResults([]);
    void recalculateRoute(draft.meetLat, draft.meetLng, place.lat, place.lng);
  };

  const addStop = (place: PlaceResult) => {
    if (draft.waypoints.length >= MAX_WAYPOINTS) return;
    const next = [...draft.waypoints, place];
    patchDraft({ waypoints: next });
    setStopResults([]);
    setStopQuery('');
    void recalculateRoute(draft.meetLat, draft.meetLng, draft.destLat, draft.destLng, next);
  };

  const removeStop = (idx: number) => {
    const next = draft.waypoints.filter((_, i) => i !== idx);
    patchDraft({ waypoints: next });
    void recalculateRoute(draft.meetLat, draft.meetLng, draft.destLat, draft.destLng, next);
  };

  const routeValidation = validateRouteStep(draft);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-create-route">
      <Header title={t('events.step2Title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <SummaryCard draft={draft} />

        <SectionHeader title={t('events.meetSection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            <TextField
              testID="event-meet-search"
              label={t('events.searchPlaceLabel')}
              placeholder={t('events.meetSearchPlaceholder')}
              value={meetQuery}
              onChangeText={setMeetQuery}
            />
            <Button
              testID="event-meet-search-btn"
              label={t('events.searchBtn')}
              variant="secondary"
              onPress={() => void runSearch(meetQuery, setMeetResults)}
            />
            {meetResults.map((p, i) => (
              <TouchableOpacity
                key={`${p.name}-${i}`}
                onPress={() => selectMeet(p)}
                style={{
                  padding: space[2],
                  borderRadius: radius.sm,
                  backgroundColor: c.surface2,
                }}
              >
                <AppText variant="body">{p.name}</AppText>
              </TouchableOpacity>
            ))}

            <AppText variant="caption" tone="text3">
              {t('events.quickPins')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {QUICK_MEETS.map((p) => (
                <TouchableOpacity
                  key={p.name}
                  testID={`event-quick-meet-${p.lat}`}
                  onPress={() => selectMeet(p)}
                  style={{
                    paddingVertical: space[1],
                    paddingHorizontal: space[3],
                    borderRadius: radius.pill,
                    backgroundColor: c.surface2,
                    borderWidth: 1,
                    borderColor: c.border,
                  }}
                >
                  <AppText variant="caption">{p.name}</AppText>
                </TouchableOpacity>
              ))}
            </View>

            <TextField
              testID="event-meet-name-input"
              label={t('events.meetNameLabel')}
              placeholder={t('events.meetNamePlaceholder')}
              value={draft.meetName}
              onChangeText={(meetName) => patchDraft({ meetName })}
            />
          </View>
        </Card>

        <SectionHeader title={t('events.routeSection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="body">{t('events.skipRouteLabel')}</AppText>
              <Switch
                testID="event-skip-route-toggle"
                value={draft.skipRoute}
                onChange={(skipRoute) => patchDraft({ skipRoute })}
                accessibilityLabel={t('events.skipRouteLabel')}
              />
            </View>

            {!draft.skipRoute ? (
              <>
                <Divider />
                <TextField
                  testID="event-dest-search"
                  label={t('events.destLabel')}
                  placeholder={t('events.destPlaceholder')}
                  value={destQuery}
                  onChangeText={setDestQuery}
                />
                <Button
                  testID="event-dest-search-btn"
                  label={t('events.searchDestBtn')}
                  variant="secondary"
                  onPress={() => void runSearch(destQuery, setDestResults)}
                />
                {destResults.map((p, i) => (
                  <TouchableOpacity
                    key={`${p.name}-${i}`}
                    onPress={() => selectDest(p)}
                    style={{
                      padding: space[2],
                      borderRadius: radius.sm,
                      backgroundColor: c.surface2,
                    }}
                  >
                    <AppText variant="body">{p.name}</AppText>
                  </TouchableOpacity>
                ))}

                {draft.waypoints.length < MAX_WAYPOINTS ? (
                  <>
                    <TextField
                      testID="event-stop-search"
                      label={t('events.addStopLabel')}
                      placeholder={t('events.stopPlaceholder')}
                      value={stopQuery}
                      onChangeText={setStopQuery}
                    />
                    <Button
                      label={t('events.searchStopBtn')}
                      variant="ghost"
                      onPress={() => void runSearch(stopQuery, setStopResults)}
                    />
                    {stopResults.map((p, i) => (
                      <TouchableOpacity
                        key={`${p.name}-${i}`}
                        onPress={() => addStop(p)}
                        style={{ padding: space[2], borderRadius: radius.sm, backgroundColor: c.surface2 }}
                      >
                        <AppText variant="body">+ {p.name}</AppText>
                      </TouchableOpacity>
                    ))}
                  </>
                ) : null}

                {draft.waypoints.map((wp, idx) => (
                  <View
                    key={`${wp.name}-${idx}`}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <AppText variant="caption" tone="text2">
                      {idx + 1}. {wp.name}
                    </AppText>
                    <Button label={t('events.removeStop')} variant="ghost" onPress={() => removeStop(idx)} />
                  </View>
                ))}

                {routingBusy ? (
                  <AppText variant="caption" tone="text2">
                    {t('events.calculatingRoute')}
                  </AppText>
                ) : null}

                {routeError ? (
                  <AppText variant="caption" tone="cautionInk" testID="event-route-fallback">
                    {t('events.routeFallback')}
                  </AppText>
                ) : null}

                {draft.distanceM !== null && draft.durationS !== null ? (
                  <AppText variant="label" tone="brandInk" testID="event-route-stats">
                    {t('events.routeStats', {
                      distance: (draft.distanceM / 1000).toFixed(1),
                      minutes: Math.round(draft.durationS / 60),
                    })}
                  </AppText>
                ) : null}
              </>
            ) : null}
          </View>
        </Card>

        {routeValidation.ok ? (
          <Button
            testID="event-route-next"
            label={t('events.nextDetails')}
            variant="primary"
            fullWidth
            onPress={() => router.push('/event/create/details')}
          />
        ) : (
          <View style={{ gap: space[2] }}>
            <Button
              testID="event-route-next"
              label={t('events.nextDetails')}
              variant="primary"
              fullWidth
              disabled
              disabledReason={t(routeValidation.reasons[0] ?? 'events.meetRequired')}
              onPress={() => {}}
            />
            <AppText variant="caption" tone="text3">
              {routeValidation.reasons.map((reason) => t(reason)).join(' · ')}
            </AppText>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
