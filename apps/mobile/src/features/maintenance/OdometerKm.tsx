import { useTranslation } from 'react-i18next';
import { useBikeOdometer } from './useBikeOdometer';

/** "Odometer: 12,345 km" using the reading this phone has counted (for use inside a Text). */
export function OdometerKm({ bike }: { bike: { id: string; odometerKm: number } }) {
  const { t } = useTranslation();
  const km = useBikeOdometer(bike);
  return <>{t('garage.odometer', { km: Math.round(km).toLocaleString() })}</>;
}
