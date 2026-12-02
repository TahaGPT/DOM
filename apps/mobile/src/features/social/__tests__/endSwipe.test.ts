import { atBottom, END_SWIPE_MIN_PX, isEndSwipe, nearBottom } from '../endSwipe';

const m = (offsetY: number, contentHeight = 3000, viewHeight = 800) => ({ offsetY, viewHeight, contentHeight });
const swipe = (over: Partial<Parameters<typeof isEndSwipe>[0]> = {}) => isEndSwipe({ startedAtBottom: true, startY: 600, endY: 400, hasMore: false, loading: false, ...over });

describe('where the page is', () => {
  it('"at the bottom" allows a few pixels of slack, and nothing before content has been measured', () => {
    expect(atBottom(m(2200))).toBe(true);
    expect(atBottom(m(2195))).toBe(true);
    expect(atBottom(m(1500))).toBe(false);
    expect(atBottom({ offsetY: 0, viewHeight: 800, contentHeight: 0 })).toBe(false);
  });
  it('the next page loads while there is still a screenful or so left', () => {
    expect(nearBottom(m(1700))).toBe(true);
    expect(nearBottom(m(500))).toBe(false);
  });
});

describe('the swipe up at the end of the feed', () => {
  it('counts only when it started at the bottom, the feed is finished, and the finger went far enough up', () => {
    expect(swipe()).toBe(true);
  });
  it('an ordinary scroll that did not start at the bottom never counts', () => {
    expect(swipe({ startedAtBottom: false })).toBe(false);
  });
  it('more rides to load: the swipe just keeps scrolling the feed', () => {
    expect(swipe({ hasMore: true })).toBe(false);
    expect(swipe({ loading: true })).toBe(false);
  });
  it('a tap or a small wobble is not a swipe; a swipe downwards is not either', () => {
    expect(swipe({ startY: 600, endY: 600 })).toBe(false);
    expect(swipe({ startY: 600, endY: 600 - END_SWIPE_MIN_PX + 1 })).toBe(false);
    expect(swipe({ startY: 600, endY: 600 - END_SWIPE_MIN_PX })).toBe(true);
    expect(swipe({ startY: 400, endY: 700 })).toBe(false);
  });
});
