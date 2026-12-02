/** F7.1 — follows and Revs. Names mirror the database functions in migration 20261202000002. */
export type LngLat = [number, number];

export type RideCard = {
  id: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  startedAt: string;
  title: string | null;
  distanceM: number;
  movingS: number;
  avgKmh: number;
  elevGainM: number;
  /** privacy-trimmed route to draw (the first and last stretch are already removed by the server), or null */
  route: LngLat[] | null;
  revCount: number;
  revved: boolean;
  isMine: boolean;
};

export type RiderSummary = { id: string; name: string; avatarUrl: string | null; city: string | null; iFollow: boolean; sharedRides: number };

export type RiderProfile = {
  id: string;
  name: string;
  avatarUrl: string | null;
  city: string | null;
  rideCount: number;
  lifetimeKm: number;
  followerCount: number;
  followingCount: number;
  iFollow: boolean;
  followsMe: boolean;
  blockedByMe: boolean;
  isMe: boolean;
};

export type SocialEvent =
  | { kind: 'follower'; at: string; userId: string; name: string }
  | { kind: 'revs'; at: string; userId: string; name: string; activityId: string; title: string | null; others: number };

export type FeedCursor = { before: string; beforeId: string } | null;
