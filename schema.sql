-- SQL Schema lengkap untuk UTS-MuhammadIkhsanHabibie + Materi react-native-latihan
-- Sesuai panduan: https://satalesmana.github.io/blog/supabase/
-- File migrasi modular tersedia di folder lib/supabase/migrations/

-- 1. Create table dompet (kompatibel dengan mode UTS & migrasi 0001)
create table if not exists dompet (
  id serial primary key,
  userId text not null,
  name text not null,
  balance integer not null default 0,
  cardBackground text not null,
  cardColor text not null,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

grant select on public.dompet to anon;
alter table "dompet" enable row level security;

create policy "dompet is public"
  on dompet for select to anon, authenticated using (true);

create policy "Authenticated users can submit scores"
  on dompet for insert to authenticated with check (true);

create policy "Authenticated users can update scores"
  on dompet for update to authenticated using (true) with check (true);

-- Catatan: Untuk skema penuh (dompet UUID, tabel transaksi, dan bucket storage 'struk'),
-- jalankan file SQL berurutan di:
-- 1) lib/supabase/migrations/0001_create_dompet.sql
-- 2) lib/supabase/migrations/0002_create_transaksi.sql
-- 3) lib/supabase/migrations/0003_create_struk_bucket.sql
