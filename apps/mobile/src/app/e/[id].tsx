/** Universal / scheme redirect: /e/:id → /event/:id (F1.6). */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function EventShortRedirect() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (!id) return <Redirect href="/" />;
  return <Redirect href={`/event/${encodeURIComponent(id)}` as never} />;
}

