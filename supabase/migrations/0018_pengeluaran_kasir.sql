-- Kasir bisa catat pengeluaran langsung dari halaman kasir.
-- Owner/admin tetap lihat semua (policy expenses_manage). Kasir hanya catatan miliknya sendiri,
-- dan hanya bisa ubah/hapus di hari yang sama.

alter table public.expenses add column if not exists created_by uuid references public.staff(id) on delete set null default auth.uid();

drop policy if exists expenses_cashier_read on public.expenses;
drop policy if exists expenses_cashier_insert on public.expenses;
drop policy if exists expenses_cashier_update on public.expenses;
drop policy if exists expenses_cashier_delete on public.expenses;

create policy expenses_cashier_read on public.expenses for select to authenticated
  using (created_by = auth.uid() and public.can_access_outlet(outlet_id));
create policy expenses_cashier_insert on public.expenses for insert to authenticated
  with check (created_by = auth.uid() and public.can_access_outlet(outlet_id));
create policy expenses_cashier_update on public.expenses for update to authenticated
  using (created_by = auth.uid() and public.can_access_outlet(outlet_id)
         and created_at >= date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')
  with check (created_by = auth.uid() and public.can_access_outlet(outlet_id));
create policy expenses_cashier_delete on public.expenses for delete to authenticated
  using (created_by = auth.uid() and public.can_access_outlet(outlet_id)
         and created_at >= date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta');

-- Daftar item pengeluaran boleh dibaca semua staff aktif (nulis tetap owner/admin)
drop policy if exists expense_categories_read on public.expense_categories;
create policy expense_categories_read on public.expense_categories for select to authenticated
  using (public.current_staff_role() is not null);

-- Foto nota: staff outlet boleh upload & lihat
drop policy if exists nota_upload on storage.objects;
drop policy if exists nota_view on storage.objects;
create policy nota_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'nota' and public.can_access_outlet(((storage.foldername(name))[1])::uuid));
create policy nota_view on storage.objects for select to authenticated
  using (bucket_id = 'nota' and public.can_access_outlet(((storage.foldername(name))[1])::uuid));

-- Hapus nota: admin, atau yang upload sendiri (misal batal simpan)
drop policy if exists nota_delete on storage.objects;
create policy nota_delete on storage.objects for delete to authenticated
  using (bucket_id = 'nota' and (public.can_manage_outlet(((storage.foldername(name))[1])::uuid) or owner_id = auth.uid()::text));
