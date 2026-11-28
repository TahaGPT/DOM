-- F2.5: Extend activities with title, notes, deleted_at columns
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.activities
  add column if not exists title      text,
  add column if not exists notes      text,
  add column if not exists deleted_at timestamptz;

comment on column public.activities.title      is 'User-set or auto-generated ride title (F2.5)';
comment on column public.activities.notes      is 'Optional free-text notes (F2.5)';
comment on column public.activities.deleted_at is 'Soft-delete timestamp; non-null = deleted (F2.5)';

-- Index to filter out deleted rows cheaply
create index if not exists activities_deleted_at_idx
  on public.activities (user_id, deleted_at)
  where deleted_at is null;

-- Update existing RLS owner select policy so deleted rides are excluded from
-- the history list (the owner can still read deleted ones via exact id if needed)
-- Note: existing "activities: owner select" already restricts to auth.uid() = user_id.
-- Deleted filtering is done client-side (.is('deleted_at', null)) to keep policy simple.

