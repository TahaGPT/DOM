/** Crash reporting (F1.1). Disabled unless EXPO_PUBLIC_SENTRY_DSN is set. All events pass through scrubEvent. */
import * as Sentry from '@sentry/react-native';
import { APP_ENV, config } from './env';
import { scrubEvent } from './privacy';

export function initSentry() {
  if (!config.sentryDsn) return false;
  Sentry.init({
    dsn: config.sentryDsn,
    environment: APP_ENV,
    sendDefaultPii: false,
    tracesSampleRate: APP_ENV === 'prod' ? 0.1 : 0,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => (crumb.category === 'console' && APP_ENV === 'prod' ? null : crumb),
  });
  return true;
}

export { Sentry };
