/**
 * Garage API (F1.4): CRUD for bikes + avatar/bike photo upload to Supabase Storage.
 * All writes are optimistic; callers should refetch on error.
 */
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { kv } from '@/lib/kv';

// ─── Types ───────────────────────────────────────────────────────────────────

export type FuelType = 'petrol' | 'ev';

export type Bike = {
  id: string;
  userId: string;
  make: string;
  model: string;
  year: number;
  fuelType: FuelType;
  tankLitres: number | null;
  rangeKm: number | null;
  odometerKm: number;
  engineCc: number | null;
  nickname: string | null;
  regNumber: string | null;
  colour: string | null;
  photoPath: string | null;
  isPrimary: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BikeInput = {
  make: string;
  model: string;
  year: number;
  fuelType: FuelType;
  tankLitres?: number | null;
  rangeKm?: number | null;
  odometerKm: number;
  engineCc?: number | null;
  nickname?: string | null;
  regNumber?: string | null;
  colour?: string | null;
  isPrimary?: boolean;
};

// ─── DB row → domain model ────────────────────────────────────────────────────

function fromRow(row: any): Bike {
  return {
    id: row.id,
    userId: row.user_id,
    make: row.make,
    model: row.model,
    year: row.year,
    fuelType: row.fuel_type as FuelType,
    tankLitres: row.tank_litres ?? null,
    rangeKm: row.range_km ?? null,
    odometerKm: row.odometer_km ?? 0,
    engineCc: row.engine_cc ?? null,
    nickname: row.nickname ?? null,
    regNumber: row.reg_number ?? null,
    colour: row.colour ?? null,
    photoPath: row.photo_path ?? null,
    isPrimary: row.is_primary ?? false,
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function userId(): string {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');
  return uid;
}

// ─── Queries ─────────────────────────────────────────────────────────────────

/** Fetch all active (non-deleted) bikes for the current user. */
export async function fetchBikes(): Promise<Bike[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = getSupabase();
  const uid = userId();
  const cacheKey = `bikes.cache.v1.${uid}`;
  try {
    const { data, error } = await sb
      .from('bikes')
      .select('*')
      .eq('user_id', uid)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });
    if (error) throw error;
    const bikes = (data ?? []).map(fromRow);
    kv.set(cacheKey, JSON.stringify(bikes)); // so papers, maintenance and the Home card still know the bike with no signal
    return bikes;
  } catch (e) {
    const cached = kv.getJson<Bike[]>(cacheKey, []);
    if (cached.length > 0) return cached;
    throw e;
  }
}

// ─── Mutations ───────────────────────────────────────────────────────────────

/** Add a new bike. Returns the created bike. Throws 'PRO_LIMIT_BIKES' on free-tier limit. */
export async function addBike(input: BikeInput): Promise<Bike> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  // If this is the first bike, force is_primary
  const existing = await fetchBikes();
  const isPrimary = input.isPrimary ?? existing.length === 0;

  const { data, error } = await sb
    .from('bikes')
    .insert({
      user_id: userId(),
      make: input.make,
      model: input.model,
      year: input.year,
      fuel_type: input.fuelType,
      tank_litres: input.tankLitres ?? null,
      range_km: input.rangeKm ?? null,
      odometer_km: input.odometerKm,
      engine_cc: input.engineCc ?? null,
      nickname: input.nickname ?? null,
      reg_number: input.regNumber ?? null,
      colour: input.colour ?? null,
      is_primary: isPrimary,
    })
    .select()
    .single();
  if (error) throw error;
  return fromRow(data);
}

/** Update a bike by id. */
export async function updateBike(id: string, input: Partial<BikeInput>): Promise<Bike> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const patch: Record<string, unknown> = {};
  if (input.make !== undefined) patch.make = input.make;
  if (input.model !== undefined) patch.model = input.model;
  if (input.year !== undefined) patch.year = input.year;
  if (input.fuelType !== undefined) patch.fuel_type = input.fuelType;
  if (input.tankLitres !== undefined) patch.tank_litres = input.tankLitres;
  if (input.rangeKm !== undefined) patch.range_km = input.rangeKm;
  if (input.odometerKm !== undefined) patch.odometer_km = input.odometerKm;
  if (input.engineCc !== undefined) patch.engine_cc = input.engineCc;
  if (input.nickname !== undefined) patch.nickname = input.nickname;
  if (input.regNumber !== undefined) patch.reg_number = input.regNumber;
  if (input.colour !== undefined) patch.colour = input.colour;
  if (input.isPrimary !== undefined) patch.is_primary = input.isPrimary;

  const { data, error } = await sb
    .from('bikes')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId())
    .select()
    .single();
  if (error) throw error;
  return fromRow(data);
}

/** Set a bike as the primary (clears is_primary on others). */
export async function setPrimaryBike(id: string): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  // Clear existing primary
  await sb
    .from('bikes')
    .update({ is_primary: false })
    .eq('user_id', userId())
    .eq('is_primary', true)
    .neq('id', id);
  // Set new primary
  const { error } = await sb
    .from('bikes')
    .update({ is_primary: true })
    .eq('id', id)
    .eq('user_id', userId());
  if (error) throw error;
}

/** Soft-delete a bike (sets deleted_at). The app shows an undo toast and can call restoreBike within 5s. */
export async function softDeleteBike(id: string): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const { error } = await sb
    .from('bikes')
    .update({ deleted_at: new Date().toISOString(), is_primary: false })
    .eq('id', id)
    .eq('user_id', userId());
  if (error) throw error;
}

/** Restore a soft-deleted bike (clears deleted_at). Called by undo toast. */
export async function restoreBike(id: string): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const { error } = await sb
    .from('bikes')
    .update({ deleted_at: null })
    .eq('id', id)
    .eq('user_id', userId());
  if (error) throw error;
}

// ─── Profile / avatar ────────────────────────────────────────────────────────

export type ProfilePatch = {
  displayName?: string;
  city?: string | null;
  bio?: string | null;
  units?: 'km' | 'mi';
  isPublic?: boolean;
  /** E.164 or null to remove */
  contactPhone?: string | null;
};

export type Profile = {
  id: string;
  displayName: string | null;
  city: string | null;
  bio: string | null;
  units: 'km' | 'mi';
  isPublic: boolean;
  avatarPath: string | null;
  contactPhone: string | null;
};

function profileFromRow(row: any): Profile {
  return {
    id: row.id,
    displayName: row.display_name ?? null,
    city: row.city ?? null,
    bio: row.bio ?? null,
    units: (row.units as 'km' | 'mi') ?? 'km',
    isPublic: row.is_public ?? false,
    avatarPath: row.avatar_path ?? null,
    contactPhone: row.contact_phone ?? null,
  };
}

export async function fetchProfile(): Promise<Profile | null> {
  if (!isSupabaseConfigured()) return null;
  const sb = getSupabase();
  const { data, error } = await sb
    .from('profiles')
    .select('id, display_name, city, bio, units, is_public, avatar_path, contact_phone')
    .eq('id', userId())
    .maybeSingle();
  if (error) throw error;
  return data ? profileFromRow(data) : null;
}

export async function updateProfile(patch: ProfilePatch): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const dbPatch: Record<string, unknown> = {};
  if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName.trim() || null;
  if (patch.city !== undefined) dbPatch.city = patch.city?.trim() || null;
  if (patch.bio !== undefined) dbPatch.bio = patch.bio?.trim() || null;
  if (patch.units !== undefined) dbPatch.units = patch.units;
  if (patch.isPublic !== undefined) dbPatch.is_public = patch.isPublic;
  if (patch.contactPhone !== undefined) dbPatch.contact_phone = patch.contactPhone;

  const { error } = await sb
    .from('profiles')
    .update(dbPatch)
    .eq('id', userId());
  if (error) throw error;
}

/** Upload avatar image (base64 or URI) to Storage, returns the storage path. */
export async function uploadAvatar(localUri: string): Promise<string> {
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured');
  const sb = getSupabase();
  const uid = userId();
  const rawExt = (localUri.split('?')[0]!.split('.').pop() ?? 'jpg').toLowerCase();
  const ext = ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(rawExt) ? rawExt : 'jpg';
  const path = `${uid}/avatar.${ext}`;

  // SDK 58: the legacy readAsStringAsync throws at runtime; the File API returns the bytes directly.
  const { File } = await import('expo-file-system');
  const buffer = await new File(localUri).arrayBuffer();

  const { error: uploadErr } = await sb.storage
    .from('avatars')
    .upload(path, buffer, { upsert: true, contentType: `image/${ext === 'jpg' ? 'jpeg' : ext}` });
  if (uploadErr) throw uploadErr;

  // Persist the path in profile
  await sb.from('profiles').update({ avatar_path: path }).eq('id', uid);
  return path;
}

/** Get a public URL for an avatar path. */
export function avatarUrl(path: string): string {
  if (!isSupabaseConfigured()) return '';
  const sb = getSupabase();
  return sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

