import { SegmentedControl } from '@mantine/core';
import { useLanguage } from '@joewdavies/minigame-kit';
import { useCallback, useState, type ComponentProps } from 'react';
import { PeakMap } from './PeakMap';
import { PeakModel } from './PeakModel';

type Props = Omit<ComponentProps<typeof PeakMap>, 'result' | 'onTap' | 'pin'>;

/** Game over: the summit in 3D, or on the map with the guesses. */
export function PeakReveal(props: Props) {
  const { t } = useLanguage();
  const [view, setView] = useState('3d');
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  if (failed) return <PeakMap {...props} result />;
  return (
    <>
      <SegmentedControl
        fullWidth
        aria-label={t('View')}
        value={view}
        onChange={setView}
        data={[
          { value: '3d', label: t('3D model') },
          { value: 'map', label: t('Map') },
        ]}
      />
      <PeakModel data={props.data} hidden={view !== '3d'} onFail={fail} />
      {view === 'map' && <PeakMap {...props} result />}
    </>
  );
}
