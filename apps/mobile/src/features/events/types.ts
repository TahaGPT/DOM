/** Group ride events (F4.1). Shapes shared by the wizard, API and preview. */
export type LatLng = { lat: number; lng: number };
export type Place = LatLng & { label: string };
export type Pace = 'chill' | 'steady' | 'spirited';
export type BikeClass = 'any' | '70cc' | '125cc' | '150cc' | 'big';
export type Visibility = 'public' | 'unlisted' | 'private';
export type EventStatus = 'draft' | 'published' | 'live' | 'ended' | 'cancelled';

export type RouteInfo = { polyline: string; distanceM: number; durationS: number };

export type EventDraft = {
  /** server id once the draft has been saved */
  id: string | null;
  title: string;
  description: string;
  coverPreset: string | null;
  coverPath: string | null;
  /** ISO string */
  startsAt: string;
  meet: Place | null;
  dest: Place | null;
  waypoints: Place[];
  route: RouteInfo | null;
  /** user chose to publish without a route (convoy then uses breadcrumb mode, F4.5) */
  skipRoute: boolean;
  pace: Pace;
  bikeClass: BikeClass;
  /** null = no limit */
  capacity: number | null;
  visibility: Visibility;
  approvalRequired: boolean;
  rules: string;
};

export type EventRecord = Omit<EventDraft, 'id' | 'skipRoute'> & {
  id: string;
  hostId: string;
  status: EventStatus;
  shareCode: string;
  cancelReason: string | null;
  publishedAt: string | null;
};

export type EventUpdate = { id: string; kind: 'host' | 'system'; body: string; createdAt: string };
export type Attendee = { userId: string; status: string; role: string; displayName: string | null };
