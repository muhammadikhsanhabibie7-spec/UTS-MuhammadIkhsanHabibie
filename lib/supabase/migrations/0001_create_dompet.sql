-- ============================================================
-- Tabel: dompet
-- Sesuai materi: https://satalesmana.github.io/blog/supabase/
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.dompet (
    id              uuid primary key default gen_random_uuid(),
    user_id         uuid references auth.users (id) on delete cascade,
    name            text not null,
    cardbackground  text not null default 'default',
    cardcolor       text not null default '#111827',
    balance         numeric(18, 0) not null default 0 check (balance >= 0),
    is_primary      boolean not null default false,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists dompet_user_id_idx
    on public.dompet (user_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists dompet_set_updated_at on public.dompet;
create trigger dompet_set_updated_at
    before update on public.dompet
    for each row
    execute function public.set_updated_at();

alter table public.dompet enable row level security;

drop policy if exists "dompet_select_own" on public.dompet;
create policy "dompet_select_own"
    on public.dompet for select
    to authenticated
    using (auth.uid() = user_id);

drop policy if exists "dompet_insert_own" on public.dompet;
create policy "dompet_insert_own"
    on public.dompet for insert
    to authenticated
    with check (auth.uid() = user_id);

drop policy if exists "dompet_update_own" on public.dompet;
create policy "dompet_update_own"
    on public.dompet for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists "dompet_delete_own" on public.dompet;
create policy "dompet_delete_own"
    on public.dompet for delete
    to authenticated
    using (auth.uid() = user_id);
