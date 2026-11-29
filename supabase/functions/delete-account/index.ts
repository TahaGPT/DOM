// delete-account Edge Function (F1.2). Deployed with JWT verification on (the default).
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are provided by the Edge runtime; never put them in the app.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve((req) =>
  handle(req, {
    async userIdFor(authorization) {
      const { data, error } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/, ''));
      return error ? null : (data.user?.id ?? null);
    },
    async deleteData(uid) {
      const { error } = await admin.rpc('delete_user_data', { target: uid });
      if (error) throw new Error(error.message);
    },
    // Photos live in Storage under "<uid>/…" in the public avatars bucket and the private bikes bucket.
    async deleteFiles(uid) {
      for (const bucket of ['avatars', 'bikes']) {
        for (;;) {
          const { data, error } = await admin.storage.from(bucket).list(uid, { limit: 100 });
          if (error || !data || data.length === 0) break;
          const paths = data.map((f) => `${uid}/${f.name}`);
          const { error: rmErr } = await admin.storage.from(bucket).remove(paths);
          if (rmErr) throw new Error(rmErr.message);
          if (data.length < 100) break;
        }
      }
    },
    async deleteAuthUser(uid) {
      const { error } = await admin.auth.admin.deleteUser(uid);
      if (!error) return 'deleted';
      if (error.status === 404) return 'not_found';
      throw new Error(error.message);
    },
  }),
);
