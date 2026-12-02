/** Loads pages of ride cards for the feed or one rider's page (F7.1). Keeps what is on screen if a refresh fails. */
import { useEffect, useRef, useState } from 'react';
import { fetchRideCards } from './api';
import type { FeedCursor, RideCard } from './types';

export type RideCards = {
  cards: RideCard[];
  loading: boolean;
  /** a refresh or page failed (cards already shown stay) */
  failed: boolean;
  hasMore: boolean;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  replace: (c: RideCard) => void;
};

export function useRideCards(scope: 'following' | 'user', userId: string | null, enabled = true): RideCards {
  const [cards, setCards] = useState<RideCard[]>([]);
  const [next, setNext] = useState<FeedCursor>(null);
  const [loading, setLoading] = useState(enabled);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // the first page loads from an effect (state is set only after the call returns); later pages and refresh run from taps
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchRideCards(scope, userId, null)
      .then((page) => { if (!cancelled) { setCards(page.cards); setNext(page.next); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [enabled, scope, userId]);

  const run = async (cursor: FeedCursor, append: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const page = await fetchRideCards(scope, userId, cursor);
      if (!mounted.current) return;
      setCards((old) => (append ? [...old, ...page.cards.filter((c) => !old.some((o) => o.id === c.id))] : page.cards));
      setNext(page.next);
      setFailed(false);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      busy.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  return {
    cards,
    loading,
    failed,
    hasMore: next !== null,
    refresh: () => run(null, false),
    loadMore: () => (next ? run(next, true) : Promise.resolve()),
    replace: (c) => setCards((old) => old.map((o) => (o.id === c.id ? c : o))),
  };
}
