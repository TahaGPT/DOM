/** dom://dev/* route (F1.7). Production builds get only this stub: the harness is never bundled. */
import { Redirect } from 'expo-router';

const Screen: () => React.ReactNode =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/DevLinkRoute').DevLinkRoute : () => <Redirect href="/" />;

export default Screen;
