/** Follow / Following (F7.1). One tap, no request step; changes at once and goes back if the call fails. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, useOptionalToast } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { follow, unfollow } from './api';

export function FollowButton({ userId, name, initial, onChange, testID }: { userId: string; name: string; initial: boolean; onChange?: (following: boolean) => void; testID?: string }) {
  const { t } = useTranslation();
  const toast = useOptionalToast();
  const me = useSession((s) => s.userId);
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!me || busy) return;
    const target = !following;
    setBusy(true);
    setFollowing(target);
    onChange?.(target);
    try {
      await (target ? follow(me, userId) : unfollow(me, userId));
    } catch {
      setFollowing(!target);
      onChange?.(!target);
      toast?.show({ message: t('social.followFailed'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      testID={testID ?? `follow-${userId}`}
      label={following ? t('social.following') : t('social.follow')}
      icon={following ? 'check' : 'add'}
      variant={following ? 'secondary' : 'primary'}
      size="md"
      accessibilityHint={following ? t('social.unfollowHint', { name }) : t('social.followHint', { name })}
      onPress={toggle}
    />
  );
}
