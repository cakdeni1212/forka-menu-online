-- =====================================================================
-- Forka Menu Online - Foto nota / bukti pengeluaran
-- Jalankan SETELAH 0010_kategori_pengeluaran.sql. Aman dijalankan ulang.
--
-- Bucket PRIVAT "nota": hanya admin/owner outlet itu yang bisa upload,
-- melihat, dan menghapus. Path: <outlet_id>/<yyyy-mm>/<uuid>.<ext>
-- Di aplikasi dibuka lewat signed URL yang berlaku sebentar.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nota', 'nota', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists nota_upload on storage.objects;
drop policy if exists nota_view on storage.objects;
drop policy if exists nota_delete on storage.objects;
create policy nota_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'nota' and public.can_manage_outlet(((storage.foldername(name))[1])::uuid));
create policy nota_view on storage.objects for select to authenticated
  using (bucket_id = 'nota' and public.can_manage_outlet(((storage.foldername(name))[1])::uuid));
create policy nota_delete on storage.objects for delete to authenticated
  using (bucket_id = 'nota' and public.can_manage_outlet(((storage.foldername(name))[1])::uuid));

alter table public.expenses add column if not exists receipt_path text;
