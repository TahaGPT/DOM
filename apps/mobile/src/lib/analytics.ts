/**
 * Product analytics (F1.1). Disabled unless EXPO_PUBLIC_POSTHOG_KEY is set. Never sends location or contact data:
 * every property goes through sanitizeProps. Study Mode (F8.1) keeps its own local log — not this.
 */
import PostHog from 'posthog-react-native';
import { APP_ENV, config } from './env';
import { sanitizeProps } from './privacy';

let client: PostHog | null = null;

export function initAnalytics() {
  if (!config.posthogKey || APP_ENV === 'study') return false;
  client = new PostHog(config.posthogKey, { host: config.posthogHost, disableGeoip: true, captureAppLifecycleEvents: true });
  return true;
}

export function track(event: string, props?: Record<string, unknown>) {
  client?.capture(event, { ...sanitizeProps(props), app_env: APP_ENV });
}
