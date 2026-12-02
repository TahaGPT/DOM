/**
 * "Swipe up at the end of the feed to find group rides" (F7.1). A pure rule, so it is tested without a screen.
 * The swipe only counts when the finger STARTED at the very bottom of the page (so scrolling normally never triggers it),
 * the feed has no more rides to load, and the finger travelled far enough upwards to be deliberate (not a tap or a wobble).
 */
export const END_SWIPE_MIN_PX = 80;
/** how close to the bottom still counts as "at the bottom" */
export const BOTTOM_SLACK_PX = 12;

export type ScrollMetrics = { offsetY: number; viewHeight: number; contentHeight: number };

export const atBottom = (m: ScrollMetrics): boolean => m.contentHeight > 0 && m.offsetY + m.viewHeight >= m.contentHeight - BOTTOM_SLACK_PX;

/** within `px` of the bottom: time to load the next page of the feed */
export const nearBottom = (m: ScrollMetrics, px = 600): boolean => m.contentHeight > 0 && m.offsetY + m.viewHeight >= m.contentHeight - px;

export function isEndSwipe(a: { startedAtBottom: boolean; startY: number; endY: number; hasMore: boolean; loading: boolean }): boolean {
  return a.startedAtBottom && !a.hasMore && !a.loading && a.startY - a.endY >= END_SWIPE_MIN_PX;
}
