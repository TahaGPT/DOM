import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/design/components';
import { config } from '@/lib/env';
import { satelliteAvailable, type BaseMap } from './baseMap';

/** Road / Satellite switch above a map. Hidden when there is no map key, because satellite cannot load without one. */
export function BaseMapToggle({ value, onChange, testID = 'base-map' }: { value: BaseMap; onChange: (b: BaseMap) => void; testID?: string }) {
  const { t } = useTranslation();
  if (!satelliteAvailable(config.maptilerKey)) return null;
  return (
    <SegmentedControl<BaseMap>
      testID={testID}
      accessibilityLabel={t('maps.view')}
      value={value}
      onChange={onChange}
      options={[{ value: 'road', label: t('maps.road') }, { value: 'satellite', label: t('maps.satellite') }]}
    />
  );
}
