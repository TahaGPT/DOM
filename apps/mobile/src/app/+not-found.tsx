/** Unknown deep links / routes fall back safely to Home (F1.6). */
import { Redirect } from 'expo-router';

export default function NotFoundFallback() {
  return <Redirect href="/" />;
}

