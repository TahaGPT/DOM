/**
 * "Ride as bot N" location source (dev builds only): the hub publishes whatever the simulated convoy pushes in, so the
 * ride screens, speed lockout and stats all follow the bot this phone is playing.
 */
import type { GpsFix } from '@dom/engine';
import type { Publish, StartSource } from '../hub';

let emit: Publish<GpsFix> | null = null;

export const botLocation: StartSource<GpsFix> = (publish, setStatus) => {
  emit = publish;
  setStatus('running');
  return () => {
    if (emit === publish) emit = null;
  };
};

export const pushBotFix = (fix: GpsFix) => emit?.(fix);
