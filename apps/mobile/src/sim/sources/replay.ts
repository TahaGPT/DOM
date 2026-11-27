/**
 * Replay sources (F1.7, dev builds only): play a GPS or sensor fixture through the same hub as real sensors.
 * A crash trace plays once and then the motion hub returns to real sensors.
 */
import { createReplay, type GpsFix, type MotionSample } from '@dom/engine';
import { GPS_FIXTURES, SENSOR_FIXTURES } from '../fixtures';
import type { StartSource } from '../hub';

export function replayLocation(fixture: string, speed: number, loop: boolean): StartSource<GpsFix> {
  return (publish, setStatus) => {
    const load = GPS_FIXTURES[fixture];
    if (!load) {
      setStatus('unavailable');
      return () => {};
    }
    const rp = createReplay(load().fixes, { speed, loop, onSample: publish, onEnd: () => setStatus('ended') });
    rp.start();
    return () => rp.stop();
  };
}

export function replayMotion(fixture: string, onEnd: () => void): StartSource<MotionSample> {
  return (publish, setStatus) => {
    const load = SENSOR_FIXTURES[fixture];
    if (!load) {
      setStatus('unavailable');
      return () => {};
    }
    const rp = createReplay(load().motion, {
      onSample: publish,
      onEnd: () => {
        setStatus('ended');
        onEnd();
      },
    });
    rp.start();
    return () => rp.stop();
  };
}
