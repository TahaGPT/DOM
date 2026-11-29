/**
 * Rescue Tag store & helpers (F3.8):
 *   - Off by default until the rider turns it on and saves.
 *   - Generates URL-safe 22-char tokens, syncs to Supabase `rescue_tags`, caches locally in KV.
 *   - Builds the public URL (`<EXPO_PUBLIC_LIVE_BASE_URL>/rescue.html?t=<token>`) and printable sticker HTML.
 */
import { kv } from '@/lib/kv';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { secureToken } from '@/lib/random';
import { rescueTagUrl } from '@/lib/env';

export const RESCUE_TAG_MAX_NOTE = 200;

export type RescueTagConfig = {
  id: string | null;
  token: string;
  active: boolean;
  showContacts: string[];
  medicalNote: string;
  revokedAt: string | null;
};

export type RescueTagScan = {
  id: string;
  scannedAt: string;
  notified: boolean;
};


const CACHE_KEY = (uid: string) => `rescue_tag.${uid}`;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/**
 * The token is the ONLY thing protecting the public page that lists the rider's contacts, so it must come from a
 * secure random source (it used Math.random before the 2026-11-29 review). 22 chars of 57 ≈ 128 bits.
 */
export function generateRescueToken(length = 22): string {
  return secureToken(length, ALPHABET);
}

/** Public page for this tag, or null while the live site (apps/live) isn't deployed/configured. */
export function buildRescueTagUrl(token: string): string | null {
  return rescueTagUrl(token);
}

export function defaultRescueTagConfig(): RescueTagConfig {
  return {
    id: null,
    token: generateRescueToken(),
    active: false,
    showContacts: [],
    medicalNote: '',
    revokedAt: null,
  };
}

export function readCachedRescueTag(uid: string): RescueTagConfig {
  const cached = kv.getJson<RescueTagConfig | null>(CACHE_KEY(uid), null);
  if (cached && typeof cached.token === 'string' && cached.token.length >= 16) {
    return {
      id: cached.id ?? null,
      token: cached.token,
      active: Boolean(cached.active),
      showContacts: Array.isArray(cached.showContacts) ? cached.showContacts : [],
      medicalNote: typeof cached.medicalNote === 'string' ? cached.medicalNote.slice(0, RESCUE_TAG_MAX_NOTE) : '',
      revokedAt: cached.revokedAt ?? null,
    };
  }
  return defaultRescueTagConfig();
}

export function writeCachedRescueTag(uid: string, config: RescueTagConfig): void {
  kv.setJson(CACHE_KEY(uid), config);
}

export async function fetchRescueTag(): Promise<{
  config: RescueTagConfig;
  scans: RescueTagScan[];
  firstName: string;
}> {
  const uid = useSession.getState().userId;
  if (!uid) {
    return { config: defaultRescueTagConfig(), scans: [], firstName: 'Rider' };
  }

  const cached = readCachedRescueTag(uid);
  if (!isSupabaseConfigured()) {
    return { config: cached, scans: [], firstName: 'Rider' };
  }

  try {
    const sb = getSupabase();
    const [{ data: profile }, { data: tagRows }] = await Promise.all([
      sb.from('profiles').select('display_name').eq('id', uid).maybeSingle(),
      sb
        .from('rescue_tags')
        .select('id,token,show_contacts,medical_note,active,revoked_at')
        .eq('rider_id', uid)
        .is('revoked_at', null)
        .order('created_at', { ascending: false })
        .limit(1),
    ]);

    const fullName = String((profile as { display_name?: string } | null)?.display_name ?? 'Rider').trim();
    const firstName = fullName.split(/\s+/)[0] || 'Rider';

    const row = (tagRows ?? [])[0] as
      | {
          id: string;
          token: string;
          show_contacts: string[] | null;
          medical_note: string | null;
          active: boolean;
          revoked_at: string | null;
        }
      | undefined;

    if (!row) {
      return { config: cached, scans: [], firstName };
    }

    const config: RescueTagConfig = {
      id: row.id,
      token: row.token,
      active: Boolean(row.active),
      showContacts: Array.isArray(row.show_contacts) ? row.show_contacts : [],
      medicalNote: row.medical_note ?? '',
      revokedAt: row.revoked_at ?? null,
    };
    writeCachedRescueTag(uid, config);

    const { data: scanRows } = await sb
      .from('rescue_tag_scans')
      .select('id,scanned_at,notified')
      .eq('tag_id', row.id)
      .order('scanned_at', { ascending: false })
      .limit(20);

    const scans: RescueTagScan[] = (scanRows ?? []).map(
      (s: { id: string; scanned_at: string; notified: boolean }) => ({
        id: s.id,
        scannedAt: s.scanned_at,
        notified: Boolean(s.notified),
      }),
    );

    return { config, scans, firstName };
  } catch {
    return { config: cached, scans: [], firstName: 'Rider' };
  }
}

export async function saveRescueTag(config: RescueTagConfig): Promise<RescueTagConfig> {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');

  const normalized: RescueTagConfig = {
    ...config,
    medicalNote: config.medicalNote.trim().slice(0, RESCUE_TAG_MAX_NOTE),
  };
  writeCachedRescueTag(uid, normalized);

  if (!isSupabaseConfigured()) {
    return normalized;
  }

  const sb = getSupabase();
  if (normalized.id) {
    const { data, error } = await sb
      .from('rescue_tags')
      .update({
        show_contacts: normalized.showContacts,
        medical_note: normalized.medicalNote || null,
        active: normalized.active,
      })
      .eq('id', normalized.id)
      .eq('rider_id', uid)
      .select('id')
      .single();
    if (error) throw error;
    const saved = { ...normalized, id: (data as { id: string }).id };
    writeCachedRescueTag(uid, saved);
    return saved;
  }

  const { data, error } = await sb
    .from('rescue_tags')
    .insert({
      rider_id: uid,
      token: normalized.token,
      show_contacts: normalized.showContacts,
      medical_note: normalized.medicalNote || null,
      active: normalized.active,
    })
    .select('id')
    .single();
  if (error) throw error;
  const saved = { ...normalized, id: (data as { id: string }).id };
  writeCachedRescueTag(uid, saved);
  return saved;
}

export async function revokeRescueTag(current: RescueTagConfig): Promise<RescueTagConfig> {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');

  if (isSupabaseConfigured() && current.id) {
    const sb = getSupabase();
    await sb
      .from('rescue_tags')
      .update({ active: false, revoked_at: new Date().toISOString() })
      .eq('id', current.id)
      .eq('rider_id', uid);
  }

  const rotated: RescueTagConfig = {
    id: null,
    token: generateRescueToken(),
    active: false,
    showContacts: current.showContacts,
    medicalNote: current.medicalNote,
    revokedAt: null,
  };
  writeCachedRescueTag(uid, rotated);
  return rotated;
}

export function buildStickerHtml(params: {
  url: string;
  firstName: string;
  qrSvgMarkup: string;
}): string {
  const safeName = params.firstName.replace(/[<>&"']/g, '');
  const safeUrl = params.url.replace(/[<>&"']/g, '');
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; background: #fff; color: #000; }
      .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
      .sticker {
        border: 2px dashed #222; border-radius: 16px; padding: 16px;
        display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px;
      }
      .brand { background: #FC6B05; color: #000; font-weight: 800; padding: 4px 10px; border-radius: 999px; font-size: 12px; letter-spacing: 0.04em; }
      .title { font-weight: 800; font-size: 15px; }
      .sub { font-size: 11px; color: #444; word-break: break-all; }
    </style>
  </head>
  <body>
    <div class="grid">
      ${[0, 1, 2, 3]
        .map(
          () => `<div class="sticker">
            <span class="brand">DOM · RESCUE TAG</span>
            <div class="title">DOM · scan if I need help</div>
            <div>${params.qrSvgMarkup}</div>
            <div class="sub">${safeName} · ${safeUrl}</div>
          </div>`,
        )
        .join('')}
    </div>
  </body>
</html>`;
}

