-- =====================================================================
-- Forka Menu Online - Upload foto produk & atur daftar lantai
-- Jalankan SETELAH 0007_pilih_lantai.sql. Aman dijalankan ulang.
--
-- 1. Bucket publik "produk" untuk foto menu. Path: <outlet_id>/<uuid>.<ext>
--    Siapa pun bisa melihat (foto tampil di menu customer),
--    hanya admin/owner outlet itu yang bisa upload/ganti/hapus.
-- 2. Admin/owner bisa mengubah daftar area duduk outlet (Lantai 1, Lantai 2, ...).
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produk', 'produk', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists produk_upload on storage.objects;
drop policy if exists produk_update on storage.objects;
drop policy if exists produk_delete on storage.objects;
create policy produk_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'produk' and public.can_manage_outlet(((storage.foldername(name))[1])::uuid));
create policy produk_update on storage.objects for update to authenticated
  using (bucket_id = 'produk' and public.can_manage_outlet(((storage.foldername(name))[1])::uuid));
create policy produk_delete on storage.objects for delete to authenticated
  using (bucket_id = 'produk' and public.can_manage_outlet(((storage.foldername(name))[1])::uuid));

create or replace function public.set_seating_areas(p_outlet_id uuid, p_areas text[])
returns text[] language plpgsql security definer set search_path = public as $$
declare
  v_areas text[];
begin
  if not public.can_manage_outlet(p_outlet_id) then
    raise exception 'Tidak punya akses ke outlet ini';
  end if;
  -- rapikan: buang kosong & duplikat, maksimal 12 area, nama maksimal 40 huruf
  select coalesce(array_agg(a order by ord), '{}') into v_areas
    from (select distinct on (lower(trim(x))) left(trim(x), 40) a, ord
            from unnest(coalesce(p_areas, '{}')) with ordinality as u(x, ord)
           where nullif(trim(x), '') is not null
           order by lower(trim(x)), ord) s;
  if cardinality(v_areas) > 12 then
    raise exception 'Maksimal 12 area';
  end if;
  update public.outlets set seating_areas = v_areas where id = p_outlet_id;
  return v_areas;
end $$;
revoke execute on function public.set_seating_areas(uuid, text[]) from public, anon;
grant execute on function public.set_seating_areas(uuid, text[]) to authenticated;
