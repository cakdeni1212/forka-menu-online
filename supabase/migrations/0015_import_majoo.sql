-- =====================================================================
-- Forka Menu Online - Penanda transaksi hasil import (mis. dari Majoo)
-- Jalankan SETELAH 0014_stok_hpp.sql. Aman dijalankan ulang.
--
-- Transaksi import: source = 'import', status langsung 'paid',
-- import_batch berisi nama batch (mis. 'majoo-2026-11') supaya bisa
-- dihapus sekaligus. Insert langsung lunas tidak memicu potong stok
-- (trigger hanya saat status BERUBAH jadi lunas) dan tidak menambah poin.
-- =====================================================================

alter type public.order_source add value if not exists 'import';
alter table public.orders add column if not exists import_batch text;
create index if not exists orders_import_batch_idx on public.orders (import_batch) where import_batch is not null;
