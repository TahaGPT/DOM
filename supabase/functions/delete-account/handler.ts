/**
 * delete-account (F1.2): removes the calling rider's private data and their auth user.
 * Pure request handler with injected dependencies, so it is unit-tested without a database (handler.test.ts).
 * Idempotent: data that is already gone, or an auth user that no longer exists, still counts as success.
 */
export type Deps = {
  /** user id for the caller's JWT, or null when the token is missing/invalid/expired */
  userIdFor: (authorization: string) => Promise<string | null>;
  /** public.delete_user_data(uid): deletes/anonymises every private table (grows with later features) */
  deleteData: (uid: string) => Promise<void>;
  /** auth.admin.deleteUser; profiles cascade from it */
  deleteAuthUser: (uid: string) => Promise<'deleted' | 'not_found'>;
  /** Removes the rider's files (avatar, bike photos) from Storage. Optional so older tests keep working. */
  deleteFiles?: (uid: string) => Promise<void>;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json(401, { error: 'not_signed_in' });
  const uid = await deps.userIdFor(authorization);
  if (!uid) return json(401, { error: 'not_signed_in' });
  try {
    await deps.deleteData(uid);
    await deps.deleteFiles?.(uid);
    const result = await deps.deleteAuthUser(uid);
    return json(200, { deleted: true, alreadyGone: result === 'not_found' });
  } catch (e) {
    console.error('delete-account failed', uid, e instanceof Error ? e.message : e);
    return json(500, { error: 'delete_failed' });
  }
}
