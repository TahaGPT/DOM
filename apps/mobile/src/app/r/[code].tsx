/** Universal / scheme redirect: /r/:code → /event/by-code/:code (F1.6). */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function RideShareCodeRedirect() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  if (!code) return <Redirect href="/" />;
  return <Redirect href={`/event/by-code/${encodeURIComponent(code)}` as never} />;
}

