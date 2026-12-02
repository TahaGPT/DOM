import { optimisticRev, toggleRev, type RevState } from '../revs';

describe('optimistic Revs', () => {
  it('Rev adds one and marks it yours; tapping again takes it back (never below 0)', () => {
    expect(optimisticRev({ revved: false, revCount: 2 })).toEqual({ revved: true, revCount: 3 });
    expect(optimisticRev({ revved: true, revCount: 3 })).toEqual({ revved: false, revCount: 2 });
    expect(optimisticRev({ revved: true, revCount: 0 })).toEqual({ revved: false, revCount: 0 });
  });

  it('the card changes before the server answers, then the server count wins', async () => {
    const seen: RevState[] = [];
    let release!: (v: { revved: boolean; count: number }) => void;
    const send = jest.fn(() => new Promise<{ revved: boolean; count: number }>((r) => { release = r; }));
    const done = toggleRev({ revved: false, revCount: 4 }, (s) => seen.push(s), send, jest.fn());
    expect(seen).toEqual([{ revved: true, revCount: 5 }]);
    expect(send).toHaveBeenCalledWith(true);
    release({ revved: true, count: 7 });
    await done;
    expect(seen[1]).toEqual({ revved: true, revCount: 7 });
  });

  it('if the call fails, the previous state comes back and the rider is told', async () => {
    const seen: RevState[] = [];
    const onFail = jest.fn();
    const before = { revved: true, revCount: 3 };
    await toggleRev(before, (s) => seen.push(s), async () => { throw new Error('offline'); }, onFail);
    expect(seen).toEqual([{ revved: false, revCount: 2 }, before]);
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});
