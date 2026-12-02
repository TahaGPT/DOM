/** A route chosen on the saved-routes screen, waiting for the planner to pick it up (F7.6). Memory only: it is gone after one use. */
import type { SavedRoute } from './savedRoutes';

let pending: SavedRoute | null = null;
export const sendToPlanner = (r: SavedRoute): void => { pending = r; };
export const takeForPlanner = (): SavedRoute | null => { const r = pending; pending = null; return r; };
