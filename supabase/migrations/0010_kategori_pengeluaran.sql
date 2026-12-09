-- =====================================================================
-- Forka Menu Online - Kategori pengeluaran 2 tingkat
-- Jalankan SETELAH 0009_pengeluaran.sql. Aman dijalankan ulang.
--
-- Kelompok: bar, dapur, operasional, lainnya
-- Item    : Bean Arabika, Susu Greenfields, Listrik, Gaji Karyawan, ...
-- Item bisa ditandai "tidak mengurangi laba" (contoh: Cashbon Keluar,
-- karena itu pinjaman yang nanti kembali, bukan biaya).
-- Daftar kategori berlaku untuk semua outlet. Admin/owner bisa menambah
-- dan mengubah; yang dihapus cukup dinonaktifkan supaya riwayat aman.
-- =====================================================================

create table if not exists public.expense_categories (
  id                  uuid primary key default gen_random_uuid(),
  grp                 text not null check (grp in ('bar', 'dapur', 'operasional', 'lainnya')),
  name                text not null check (length(trim(name)) between 1 and 40),
  description         text check (description is null or length(description) <= 120),
  exclude_from_profit boolean not null default false,
  is_active           boolean not null default true,
  sort_order          int not null default 0,
  created_at          timestamptz not null default now()
);
create unique index if not exists expense_categories_name_key on public.expense_categories (lower(name));

alter table public.expense_categories enable row level security;
drop policy if exists expense_categories_read on public.expense_categories;
drop policy if exists expense_categories_write on public.expense_categories;
create policy expense_categories_read on public.expense_categories for select to authenticated
  using (public.current_staff_role() in ('owner', 'admin'));
create policy expense_categories_write on public.expense_categories for all to authenticated
  using (public.current_staff_role() in ('owner', 'admin'))
  with check (public.current_staff_role() in ('owner', 'admin'));
grant select, insert, update on public.expense_categories to authenticated;
revoke all on public.expense_categories from anon;

-- Pengeluaran menyimpan salinan kelompok & flag laba (supaya laporan lama tidak berubah
-- kalau kategori diganti kelompoknya di kemudian hari)
alter table public.expenses
  add column if not exists category_group text not null default 'lainnya'
    check (category_group in ('bar', 'dapur', 'operasional', 'lainnya')),
  add column if not exists exclude_from_profit boolean not null default false;

-- Data awal
insert into public.expense_categories (grp, name, description, exclude_from_profit, sort_order) values
  -- BAR
  ('bar', 'Bean Arabika', 'Pembelian kopi', false, 10),
  ('bar', 'Bean Robusta', null, false, 11),
  ('bar', 'Bean Filter', null, false, 12),
  ('bar', 'Susu Greenfields', 'Pembelian susu', false, 20),
  ('bar', 'Susu F10 Fiona', null, false, 21),
  ('bar', 'Rich Milk Diamond', null, false, 22),
  ('bar', 'Susu Evaporasi', null, false, 23),
  ('bar', 'Susu SKM', null, false, 24),
  ('bar', 'Whipcream', null, false, 25),
  ('bar', 'Matcha Bubuk', null, false, 30),
  ('bar', 'Taro Bubuk', null, false, 31),
  ('bar', 'Coklat Bubuk', null, false, 32),
  ('bar', 'Syrup Caline', null, false, 40),
  ('bar', 'Syrup Fructose', null, false, 41),
  ('bar', 'Sirup Marjan', null, false, 42),
  ('bar', 'Ramoe', null, false, 43),
  ('bar', 'Lychee', null, false, 44),
  ('bar', 'Strawberry', null, false, 45),
  ('bar', 'Es Batu', null, false, 50),
  ('bar', 'Galon Aqua', 'Air Aqua', false, 51),
  ('bar', 'Galon Cleo', null, false, 52),
  ('bar', 'Cleo Botol', null, false, 53),
  ('bar', 'Cup', null, false, 60),
  ('bar', 'Paper Filter', null, false, 61),
  ('bar', 'Kertas Roti', null, false, 62),
  ('bar', 'Tisu', null, false, 63),
  ('bar', 'Bahan Bar', 'Bahan bar lainnya', false, 70),
  ('bar', 'Overtime', null, false, 80),
  -- DAPUR
  ('dapur', 'Ayam', null, false, 10),
  ('dapur', 'Daging Slice', null, false, 11),
  ('dapur', 'Oseng Daging', null, false, 12),
  ('dapur', 'Telur', null, false, 13),
  ('dapur', 'Sosis', null, false, 14),
  ('dapur', 'Sosis Solo', null, false, 15),
  ('dapur', 'Nugget', null, false, 16),
  ('dapur', 'Beras', null, false, 20),
  ('dapur', 'Sayur', null, false, 21),
  ('dapur', 'Kentang', 'Kentang Home Crinkle', false, 22),
  ('dapur', 'Minyak', null, false, 23),
  ('dapur', 'Gas', 'Gas LPG', false, 24),
  ('dapur', 'Dimsum', null, false, 30),
  ('dapur', 'Risol Mayo', 'Riso Dela', false, 31),
  ('dapur', 'Cheese Cake', null, false, 32),
  ('dapur', 'Tiramisu', null, false, 33),
  ('dapur', 'Pudding Caramel', null, false, 34),
  ('dapur', 'Bahan Dapur', 'Bahan dapur lainnya', false, 40),
  -- OPERASIONAL
  ('operasional', 'Gaji Karyawan', 'Pembayaran gaji karyawan', false, 10),
  ('operasional', 'Listrik', 'Tagihan listrik PLN', false, 20),
  ('operasional', 'Internet', 'Tagihan internet', false, 21),
  ('operasional', 'Bangunan', 'Sewa & perbaikan bangunan', false, 30),
  ('operasional', 'Transportasi', 'Biaya transportasi', false, 40),
  ('operasional', 'Biaya Iklan & Promosi', null, false, 50),
  ('operasional', 'Lain-lain', 'Pengeluaran lain-lain', false, 90),
  -- LAINNYA (tidak dihitung sebagai biaya)
  ('lainnya', 'Cashbon Keluar', 'Pinjaman ke karyawan/debitur, tidak mengurangi laba', true, 10)
on conflict do nothing;

-- Pengeluaran yang sudah tercatat dengan kategori lama: ikutkan kelompoknya
update public.expenses e
   set category_group = c.grp, exclude_from_profit = c.exclude_from_profit
  from public.expense_categories c
 where lower(c.name) = lower(e.category) and e.category_group = 'lainnya' and c.grp <> 'lainnya';
