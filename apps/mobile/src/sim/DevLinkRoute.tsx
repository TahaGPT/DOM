/** Handles a dom://dev/* deep link (F1.7): parse → apply → show the Simulation menu. Dev builds only. */
import { useEffect } from 'react';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { APP_ENV } from '@/lib/env';
import { applyDevCommand } from './commands';
import { parseDevLink } from './devLinks';
import { DevMenu } from './DevMenu';

export function DevLinkRoute() {
  const path = usePathname();
  const params = useGlobalSearchParams<Record<string, string>>();
  const query = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string' && !['id', 'action'].includes(e[0])),
  ).toString();
  const link = `dom://${path.replace(/^\//, '')}${query ? `?${query}` : ''}`;
  useEffect(() => {
    const cmd = parseDevLink(link, APP_ENV);
    if (cmd) applyDevCommand(cmd);
    if (path !== '/dev/menu') router.replace('/dev/menu');
  }, [link, path]);
  return <DevMenu />;
}
