import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/design/components';
import type { BaseMap } from './baseMap';

/** Standard / Satellite / Hybrid map mode selector (all modes unlocked and functional). */
export function BaseMapToggle({ value, onChange, testID = 'base-map' }: { value: BaseMap; onChange: (b: BaseMap) => void; testID?: string }) {
  const { t } = useTranslation();
  return (
    <SegmentedControl<BaseMap>
      testID={testID}
      accessibilityLabel={t('maps.view')}
      value={value}
      onChange={onChange}
      options={[
        { value: 'road', label: t('maps.road') },
        { value: 'satellite', label: t('maps.satellite') },
        { value: 'hybrid', label: t('maps.hybrid') },
      ]}
    />
  );
}
