create table if not exists public.retro_sync_state (
    user_id uuid primary key default auth.uid()
        references auth.users (id) on delete cascade,
    messages jsonb not null default '[]'::jsonb
        check (jsonb_typeof(messages) = 'array'),
    spins jsonb not null default '[]'::jsonb
        check (jsonb_typeof(spins) = 'array'),
    real_numbers integer[] not null default '{}',
    current_sector jsonb
        check (current_sector is null or jsonb_typeof(current_sector) = 'object'),
    attempts integer not null default 0 check (attempts >= 0),
    hits integer not null default 0 check (hits >= 0 and hits <= attempts),
    updated_at timestamptz not null default now()
);

alter table public.retro_sync_state enable row level security;

grant select, insert, update, delete
    on public.retro_sync_state to authenticated;

drop policy if exists "Users manage their own Retro Sync state"
    on public.retro_sync_state;
create policy "Users manage their own Retro Sync state"
    on public.retro_sync_state for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
