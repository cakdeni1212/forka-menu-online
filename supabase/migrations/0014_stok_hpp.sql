-- =====================================================================
-- Forka Menu Online - Bahan, stok, resep/HPP, dan stok opname
-- Jalankan SETELAH 0013_absen_radius.sql. Aman dijalankan ulang.
--
-- - inventory_items   : bahan per outlet (BAR, Dapur, Kemasan, Produk jadi)
--                       satuan dasar gr / ml / pcs, stok, harga rata-rata per satuan
-- - products          : + hpp_mode ('none' | 'recipe' | 'manual') & hpp_manual
-- - recipe_items      : resep menu = bahan x takaran (satuan dasar)
-- - stock_movements   : semua mutasi stok (belanja, terjual, opname, buang, koreksi)
-- - stock_opnames     : sesi hitung fisik + baris selisih per bahan
-- - order_items.cost  : HPP per baris saat pesanan lunas (untuk laba kotor)
--
-- Otomatis:
-- - Pesanan berubah jadi LUNAS -> stok bahan berkurang sesuai resep, HPP dicatat.
-- - Belanja (record_purchase) -> stok bertambah, harga rata-rata diperbarui
--   (rata-rata tertimbang).
-- - Opname (submit_opname) -> stok disamakan dengan hitungan fisik, selisih dicatat.
-- Hanya admin/owner yang bisa mengelola; kasir tidak melihat HPP.
-- =====================================================================

-- Bahan ----------------------------------------------------------------
create table if not exists public.inventory_items (
  id               uuid primary key default gen_random_uuid(),
  outlet_id        uuid not null references public.outlets(id) on delete cascade,
  name             text not null check (length(trim(name)) between 1 and 60),
  grp              text not null default 'bar' check (grp in ('bar', 'dapur', 'kemasan', 'produk')),
  unit             text not null default 'pcs' check (unit in ('gr', 'ml', 'pcs')),
  stock            numeric(14, 3) not null default 0,
  avg_cost         numeric(14, 4) not null default 0 check (avg_cost >= 0),   -- Rp per satuan dasar
  min_stock        numeric(14, 3) not null default 0 check (min_stock >= 0),
  expense_category text,                                                       -- nama item pengeluaran yang menambah stok ini
  is_active        boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now()
);
create unique index if not exists inventory_items_outlet_name_key on public.inventory_items (outlet_id, lower(name));

-- HPP produk -------------------------------------------------------------
alter table public.products
  add column if not exists hpp_mode text not null default 'none' check (hpp_mode in ('none', 'recipe', 'manual')),
  add column if not exists hpp_manual int not null default 0 check (hpp_manual >= 0);

create table if not exists public.recipe_items (
  product_id uuid not null references public.products(id) on delete cascade,
  item_id    uuid not null references public.inventory_items(id) on delete cascade,
  qty        numeric(14, 3) not null check (qty > 0),
  primary key (product_id, item_id)
);

alter table public.order_items add column if not exists cost int;  -- HPP total baris (harga pokok x qty)

-- Mutasi stok -------------------------------------------------------------
create table if not exists public.stock_movements (
  id         uuid primary key default gen_random_uuid(),
  outlet_id  uuid not null references public.outlets(id) on delete cascade,
  item_id    uuid not null references public.inventory_items(id) on delete cascade,
  type       text not null check (type in ('purchase', 'sale', 'opname', 'waste', 'adjust')),
  qty        numeric(14, 3) not null,          -- + masuk, - keluar
  unit_cost  numeric(14, 4) not null default 0,
  stock_after numeric(14, 3),
  order_id   uuid references public.orders(id) on delete set null,
  expense_id uuid references public.expenses(id) on delete set null,
  opname_id  uuid,
  note       text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_item_time_idx on public.stock_movements (item_id, created_at desc);
create index if not exists stock_movements_outlet_time_idx on public.stock_movements (outlet_id, created_at desc);

-- Stok opname -------------------------------------------------------------
create table if not exists public.stock_opnames (
  id          uuid primary key default gen_random_uuid(),
  outlet_id   uuid not null references public.outlets(id) on delete cascade,
  note        text,
  item_count  int not null default 0,
  value_diff  numeric(14, 2) not null default 0,  -- total nilai selisih (Rp), negatif = kurang
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create table if not exists public.stock_opname_lines (
  opname_id   uuid not null references public.stock_opnames(id) on delete cascade,
  item_id     uuid not null references public.inventory_items(id) on delete cascade,
  system_qty  numeric(14, 3) not null,
  counted_qty numeric(14, 3) not null,
  diff        numeric(14, 3) not null,
  unit_cost   numeric(14, 4) not null default 0,
  primary key (opname_id, item_id)
);

-- RLS ---------------------------------------------------------------------
alter table public.inventory_items    enable row level security;
alter table public.recipe_items       enable row level security;
alter table public.stock_movements    enable row level security;
alter table public.stock_opnames      enable row level security;
alter table public.stock_opname_lines enable row level security;

drop policy if exists inventory_items_manage on public.inventory_items;
drop policy if exists recipe_items_manage on public.recipe_items;
drop policy if exists stock_movements_read on public.stock_movements;
drop policy if exists stock_opnames_read on public.stock_opnames;
drop policy if exists stock_opname_lines_read on public.stock_opname_lines;

create policy inventory_items_manage on public.inventory_items for all to authenticated
  using (public.can_manage_outlet(outlet_id)) with check (public.can_manage_outlet(outlet_id));
create policy recipe_items_manage on public.recipe_items for all to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and public.can_manage_outlet(p.outlet_id)))
  with check (exists (select 1 from public.products p join public.inventory_items i on i.id = item_id
                       where p.id = product_id and i.outlet_id = p.outlet_id and public.can_manage_outlet(p.outlet_id)));
-- mutasi & opname hanya lewat fungsi di bawah (tidak bisa ditulis langsung)
create policy stock_movements_read on public.stock_movements for select to authenticated using (public.can_manage_outlet(outlet_id));
create policy stock_opnames_read on public.stock_opnames for select to authenticated using (public.can_manage_outlet(outlet_id));
create policy stock_opname_lines_read on public.stock_opname_lines for select to authenticated
  using (exists (select 1 from public.stock_opnames o where o.id = opname_id and public.can_manage_outlet(o.outlet_id)));

grant select, insert, update, delete on public.inventory_items, public.recipe_items to authenticated;
grant select on public.stock_movements, public.stock_opnames, public.stock_opname_lines to authenticated;
revoke all on public.inventory_items, public.recipe_items, public.stock_movements, public.stock_opnames, public.stock_opname_lines from anon;

-- HPP satu produk (per porsi) ---------------------------------------------
create or replace function public.product_hpp(p_product_id uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case p.hpp_mode
           when 'manual' then p.hpp_manual::numeric
           when 'recipe' then coalesce((select sum(r.qty * i.avg_cost) from public.recipe_items r
                                         join public.inventory_items i on i.id = r.item_id
                                        where r.product_id = p.id), 0)
           else null end
    from public.products p where p.id = p_product_id
$$;

-- Pesanan lunas -> kurangi stok sesuai resep & catat HPP -------------------
create or replace function public.on_order_paid_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  oi   record;
  r    record;
  v_cost numeric;
begin
  if new.status <> 'paid' or old.status = 'paid' then return new; end if;

  for oi in select * from public.order_items where order_id = new.id loop
    v_cost := null;
    if oi.product_id is not null then
      v_cost := public.product_hpp(oi.product_id);
      for r in select ri.item_id, ri.qty * oi.qty as use_qty, i.avg_cost
                 from public.recipe_items ri
                 join public.products p on p.id = ri.product_id and p.hpp_mode = 'recipe'
                 join public.inventory_items i on i.id = ri.item_id
                where ri.product_id = oi.product_id loop
        update public.inventory_items set stock = stock - r.use_qty where id = r.item_id;
        insert into public.stock_movements (outlet_id, item_id, type, qty, unit_cost, stock_after, order_id, note, created_by)
        select new.outlet_id, r.item_id, 'sale', -r.use_qty, r.avg_cost, i.stock, new.id, new.order_no, auth.uid()
          from public.inventory_items i where i.id = r.item_id;
      end loop;
    end if;
    update public.order_items set cost = case when v_cost is null then null else round(v_cost * oi.qty) end where id = oi.id;
  end loop;
  return new;
end $$;

drop trigger if exists orders_paid_stock on public.orders;
create trigger orders_paid_stock after update of status on public.orders
  for each row when (new.status = 'paid' and old.status is distinct from 'paid')
  execute function public.on_order_paid_stock();

-- Belanja bahan: tambah stok + rata-rata tertimbang -------------------------
create or replace function public.record_purchase(p_item_id uuid, p_qty numeric, p_total int, p_expense_id uuid default null, p_note text default null)
returns public.inventory_items language plpgsql security definer set search_path = public as $$
declare
  it public.inventory_items;
  base numeric;
begin
  select * into it from public.inventory_items where id = p_item_id for update;
  if not found or not public.can_manage_outlet(it.outlet_id) then raise exception 'Bahan tidak ditemukan / tidak punya akses'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Jumlah belanja harus lebih dari 0'; end if;
  if p_total is null or p_total < 0 then raise exception 'Nominal belanja tidak valid'; end if;
  base := greatest(it.stock, 0);
  update public.inventory_items
     set avg_cost = case when base + p_qty > 0 then (base * avg_cost + p_total) / (base + p_qty) else avg_cost end,
         stock = stock + p_qty
   where id = p_item_id
   returning * into it;
  insert into public.stock_movements (outlet_id, item_id, type, qty, unit_cost, stock_after, expense_id, note)
  values (it.outlet_id, it.id, 'purchase', p_qty, p_total / p_qty, it.stock, p_expense_id, left(p_note, 200));
  return it;
end $$;

-- Bahan terbuang / rusak / koreksi manual -----------------------------------
create or replace function public.record_stock_change(p_item_id uuid, p_qty numeric, p_type text, p_note text default null)
returns public.inventory_items language plpgsql security definer set search_path = public as $$
declare
  it public.inventory_items;
begin
  if p_type not in ('waste', 'adjust') then raise exception 'Jenis mutasi tidak valid'; end if;
  select * into it from public.inventory_items where id = p_item_id for update;
  if not found or not public.can_manage_outlet(it.outlet_id) then raise exception 'Bahan tidak ditemukan / tidak punya akses'; end if;
  if p_qty is null or p_qty = 0 then raise exception 'Jumlah tidak boleh 0'; end if;
  if p_type = 'waste' and p_qty > 0 then p_qty := -p_qty; end if;
  update public.inventory_items set stock = stock + p_qty where id = p_item_id returning * into it;
  insert into public.stock_movements (outlet_id, item_id, type, qty, unit_cost, stock_after, note)
  values (it.outlet_id, it.id, p_type, p_qty, it.avg_cost, it.stock, left(p_note, 200));
  return it;
end $$;

-- Stok opname: samakan stok dengan hitungan fisik -----------------------------
-- p_lines: [{ "item_id": "...", "counted": 1234.5 }, ...]
create or replace function public.submit_opname(p_outlet_id uuid, p_lines jsonb, p_note text default null)
returns public.stock_opnames language plpgsql security definer set search_path = public as $$
declare
  op   public.stock_opnames;
  ln   jsonb;
  it   public.inventory_items;
  cnt  numeric;
  d    numeric;
  total_val numeric := 0;
  n    int := 0;
begin
  if not public.can_manage_outlet(p_outlet_id) then raise exception 'Khusus admin/owner outlet ini'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Belum ada bahan yang dihitung'; end if;

  insert into public.stock_opnames (outlet_id, note) values (p_outlet_id, left(nullif(trim(p_note), ''), 300)) returning * into op;

  for ln in select * from jsonb_array_elements(p_lines) loop
    cnt := (ln->>'counted')::numeric;
    if cnt is null or cnt < 0 then raise exception 'Hasil hitung tidak valid'; end if;
    select * into it from public.inventory_items where id = (ln->>'item_id')::uuid and outlet_id = p_outlet_id for update;
    if not found then raise exception 'Bahan tidak ditemukan'; end if;
    d := cnt - it.stock;
    insert into public.stock_opname_lines (opname_id, item_id, system_qty, counted_qty, diff, unit_cost)
    values (op.id, it.id, it.stock, cnt, d, it.avg_cost);
    if d <> 0 then
      update public.inventory_items set stock = cnt where id = it.id;
      insert into public.stock_movements (outlet_id, item_id, type, qty, unit_cost, stock_after, opname_id, note)
      values (p_outlet_id, it.id, 'opname', d, it.avg_cost, cnt, op.id, 'Stok opname');
    end if;
    total_val := total_val + d * it.avg_cost;
    n := n + 1;
  end loop;

  update public.stock_opnames set item_count = n, value_diff = round(total_val, 2) where id = op.id returning * into op;
  return op;
end $$;

revoke execute on function public.product_hpp(uuid) from public, anon;
revoke execute on function public.record_purchase(uuid, numeric, int, uuid, text) from public, anon;
revoke execute on function public.record_stock_change(uuid, numeric, text, text) from public, anon;
revoke execute on function public.submit_opname(uuid, jsonb, text) from public, anon;
grant execute on function public.product_hpp(uuid) to authenticated;
grant execute on function public.record_purchase(uuid, numeric, int, uuid, text) to authenticated;
grant execute on function public.record_stock_change(uuid, numeric, text, text) to authenticated;
grant execute on function public.submit_opname(uuid, jsonb, text) to authenticated;

-- Data awal: bahan dari daftar item pengeluaran (satuan bisa diubah di Admin) ---
insert into public.inventory_items (outlet_id, name, grp, unit, expense_category, sort_order)
select o.id, s.name, s.grp, s.unit, s.name, s.so
  from public.outlets o,
  (values
    ('Bean Arabika','bar','gr',10), ('Bean Robusta','bar','gr',11), ('Bean Filter','bar','gr',12),
    ('Susu Greenfields','bar','ml',20), ('Susu F10 Fiona','bar','ml',21), ('Rich Milk Diamond','bar','ml',22),
    ('Susu Evaporasi','bar','ml',23), ('Susu SKM','bar','ml',24), ('Whipcream','bar','ml',25),
    ('Matcha Bubuk','bar','gr',30), ('Taro Bubuk','bar','gr',31), ('Coklat Bubuk','bar','gr',32),
    ('Syrup Caline','bar','ml',40), ('Syrup Fructose','bar','ml',41), ('Sirup Marjan','bar','ml',42),
    ('Ramoe','bar','ml',43), ('Lychee','bar','gr',44), ('Strawberry','bar','gr',45),
    ('Es Batu','bar','gr',50), ('Galon Aqua','bar','ml',51), ('Galon Cleo','bar','ml',52),
    ('Cup','kemasan','pcs',60), ('Paper Filter','kemasan','pcs',61), ('Kertas Roti','kemasan','pcs',62), ('Tisu','kemasan','pcs',63),
    ('Ayam','dapur','gr',10), ('Daging Slice','dapur','gr',11), ('Oseng Daging','dapur','gr',12), ('Telur','dapur','pcs',13),
    ('Sosis','dapur','pcs',14), ('Nugget','dapur','gr',16), ('Beras','dapur','gr',20), ('Sayur','dapur','gr',21),
    ('Kentang','dapur','gr',22), ('Minyak','dapur','ml',23),
    ('Cleo Botol','produk','pcs',10), ('Cheese Cake','produk','pcs',11), ('Tiramisu','produk','pcs',12),
    ('Pudding Caramel','produk','pcs',13), ('Dimsum','produk','pcs',14), ('Risol Mayo','produk','pcs',15), ('Sosis Solo','produk','pcs',16)
  ) as s(name, grp, unit, so)
 where o.slug = 'forka-pusat'
on conflict do nothing;
