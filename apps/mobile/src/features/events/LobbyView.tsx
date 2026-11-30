/**
 * Ride-day lobby list (F4.3): "Here · On the way · Not checked in", each with an icon and words. Lead and Sweep are
 * text badges (▲ LEAD / ▼ SWEEP), never colour alone. The host opens a rider's row with a visible "Options" button
 * (not a hidden long-press) to assign a role, mark them here or remove them.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, StatusPill, type IconName } from '@/design/components';
import { lobbySections, minutesUntil, type LobbyRider, type RideRole } from './lobby';

export type RiderAction = { kind: 'role'; role: RideRole } | { kind: 'here' } | { kind: 'remove' };

export const roleBadge = (role: RideRole) => (role === 'lead' ? '▲ LEAD' : role === 'sweep' ? '▼ SWEEP' : role === 'marshal' ? '◆ MARSHAL' : null);

export function LobbyView({ riders, isHost, myId, hostId, onAction, now }: {
  riders: LobbyRider[];
  isHost: boolean;
  myId: string | null;
  hostId: string;
  onAction: (rider: LobbyRider, action: RiderAction) => void;
  now: number;
}) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const s = lobbySections(riders);

  const act = (r: LobbyRider, a: RiderAction) => {
    setOpen(null);
    onAction(r, a);
  };

  const section = (key: 'here' | 'onTheWay' | 'missing', icon: IconName, list: LobbyRider[]) => (
    <Card testID={`lobby-${key}`}>
      <View style={{ gap: space[2] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Icon name={icon} size={18} />
          <AppText variant="label" accessibilityRole="header">{t(`events.lobby.sections.${key}`, { n: list.length })}</AppText>
        </View>
        {list.map((r) => {
          const name = r.displayName ?? t('events.manage.rider');
          const badge = roleBadge(r.role);
          const detail = [
            r.userId === myId ? t('events.lobby.you') : null,
            r.userId === hostId ? t('events.lobby.hostTag') : null,
            key === 'onTheWay' && r.onTheWayEta ? t('events.lobby.etaAbout', { n: minutesUntil(r.onTheWayEta, now) }) : null,
          ].filter(Boolean).join(' · ');
          return (
            <View key={r.userId} testID={`rider-${r.userId}`} style={{ gap: space[2] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="body">{name}</AppText>
                  {detail ? <AppText variant="caption" tone="text3">{detail}</AppText> : null}
                </View>
                {badge && <StatusPill testID={`badge-${r.userId}`} tone="neutral" icon="convoy" label={badge} />}
                {isHost && (
                  <Button
                    testID={`options-${r.userId}`}
                    label={t(open === r.userId ? 'events.lobby.close' : 'events.lobby.options')}
                    accessibilityHint={t('events.lobby.optionsFor', { name })}
                    variant="ghost"
                    onPress={() => setOpen(open === r.userId ? null : r.userId)}
                  />
                )}
              </View>
              {isHost && open === r.userId && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {r.role !== 'lead' && <Button testID={`make-lead-${r.userId}`} label={t('events.lobby.makeLead')} variant="secondary" onPress={() => act(r, { kind: 'role', role: 'lead' })} />}
                  {r.role !== 'sweep' && <Button testID={`make-sweep-${r.userId}`} label={t('events.lobby.makeSweep')} variant="secondary" onPress={() => act(r, { kind: 'role', role: 'sweep' })} />}
                  {r.role !== 'rider' && <Button testID={`clear-role-${r.userId}`} label={t('events.lobby.clearRole')} variant="ghost" onPress={() => act(r, { kind: 'role', role: 'rider' })} />}
                  {!r.checkedInAt && <Button testID={`mark-here-${r.userId}`} label={t('events.lobby.markHere')} variant="secondary" onPress={() => act(r, { kind: 'here' })} />}
                  {r.userId !== hostId && <Button testID={`remove-${r.userId}`} label={t('events.lobby.remove')} variant="ghost" onPress={() => act(r, { kind: 'remove' })} />}
                </View>
              )}
            </View>
          );
        })}
      </View>
    </Card>
  );

  return (
    <View style={{ gap: space[3] }}>
      {section('here', 'check', s.here)}
      {section('onTheWay', 'route', s.onTheWay)}
      {section('missing', 'clock', s.missing)}
    </View>
  );
}
