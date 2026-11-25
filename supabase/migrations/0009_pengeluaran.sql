-- =====================================================================
-- Forka Menu Online - Pengeluaran outlet
-- Jalankan SETELAH 0008_foto_produk_area.sql. Aman dijalankan ulang.
--
-- Admin/owner mencatat pengeluaran (bahan baku, gaji, sewa, listrik, ...)
-- per outlet per tanggal. Dashboard menghitung laba = penjualan terbayar
-- dikurangi pengeluaran di periode yang sama.
-- Kasir tidak bisa melihat atau mengisi pengeluaran.
-- =====================================================================

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  outlet_id    uuid not null references public.outlets(id) on delete cascade,
  expense_date date not null default (now() at time zone 'Asia/Jakarta')::date,
  category     text not null check (length(trim(category)) between 1 and 40),
  amount       int  not null check (amount > 0 and amount <= 1000000000),
  note         text check (note is null or length(note) <= 300),
  paid_with    text not null default 'cash' check (paid_with in ('cash', 'transfer', 'qris', 'other')),
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists expenses_outlet_date_idx on public.expenses (outlet_id, expense_date);

alter table public.expenses enable row level security;

drop policy if exists expenses_manage on public.expenses;
create policy expenses_manage on public.expenses for all to authenticated
  using (public.can_manage_outlet(outlet_id))
  with check (public.can_manage_outlet(outlet_id));

grant select, insert, update, delete on public.expenses to authenticated;
revoke all on public.expenses from anon;
