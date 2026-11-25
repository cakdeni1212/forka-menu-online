-- =====================================================================
-- Forka Menu Online - Customer pilih lantai saat pesan dari QR umum
-- Jalankan SETELAH 0006_alur_order_qr_umum.sql. Aman dijalankan ulang.
--
-- 1. Tiap outlet punya daftar area duduk (default Lantai 1, Lantai 2).
-- 2. Pesanan menyimpan area. Dari QR meja: ikut area meja.
--    Dari QR umum: customer wajib pilih salah satu area outlet
--    (kalau outlet tidak punya daftar area, boleh kosong).
-- 3. Status pesanan publik ikut menampilkan area.
-- =====================================================================

alter table public.outlets
  add column if not exists seating_areas text[] not null default '{"Lantai 1","Lantai 2"}';
grant select (seating_areas) on public.outlets to anon, authenticated;

alter table public.orders add column if not exists area text;

drop function if exists public.place_qr_order(text, jsonb, text, text, text);
create or replace function public.place_qr_order(
  p_table_token    text,
  p_items          jsonb,
  p_customer_name  text default null,
  p_customer_phone text default null,
  p_note           text default null,
  p_area           text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_outlet_id uuid;
  v_table_id  uuid;
  v_area      text;
  v_areas     text[];
  v_order     public.orders;
  v_date      date := (now() at time zone 'Asia/Jakarta')::date;
  v_item      jsonb;
  v_product   public.products;
  v_qty       int;
  v_total     int := 0;
begin
  select t.outlet_id, t.id, t.area into v_outlet_id, v_table_id, v_area
    from public.tables t join public.outlets o on o.id = t.outlet_id
   where t.token = p_table_token and t.is_active and o.is_active;
  if v_outlet_id is null then
    select o.id, o.seating_areas into v_outlet_id, v_areas
      from public.outlets o where o.qr_token = p_table_token and o.is_active;
    if v_outlet_id is null then
      raise exception 'QR tidak valid atau outlet sedang tutup';
    end if;
    v_area := nullif(trim(p_area), '');
    if coalesce(cardinality(v_areas), 0) > 0 and (v_area is null or not (v_area = any(v_areas))) then
      raise exception 'Pilih lantai dulu ya';
    end if;
  end if;

  if nullif(trim(p_customer_name), '') is null then
    raise exception 'Isi nama dulu ya, biar kasir gampang manggil';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang masih kosong';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Terlalu banyak item dalam satu pesanan';
  end if;

  insert into public.orders (outlet_id, table_id, area, order_no, business_date, source, customer_name, customer_phone, note)
  values (v_outlet_id, v_table_id, left(v_area, 40), public.next_order_no(v_outlet_id, v_date), v_date, 'qr',
          left(trim(p_customer_name), 60),
          left(nullif(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9+]', '', 'g'), ''), 20),
          left(nullif(trim(p_note), ''), 300))
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'Jumlah item tidak valid';
    end if;
    select * into v_product from public.products
     where id = (v_item->>'product_id')::uuid and outlet_id = v_outlet_id and is_available;
    if not found then
      raise exception 'Ada menu yang sudah tidak tersedia, silakan muat ulang menu';
    end if;
    insert into public.order_items (order_id, product_id, name, price, qty, note)
    values (v_order.id, v_product.id, v_product.name, v_product.price, v_qty, left(nullif(trim(v_item->>'note'), ''), 120));
    v_total := v_total + v_product.price * v_qty;
  end loop;

  update public.orders set subtotal = v_total, total = v_total where id = v_order.id;
  return jsonb_build_object('id', v_order.id, 'order_no', v_order.order_no, 'total', v_total);
end $$;

revoke execute on function public.place_qr_order(text, jsonb, text, text, text, text) from public;
grant execute on function public.place_qr_order(text, jsonb, text, text, text, text) to anon, authenticated;

-- Status pesanan publik: area dari meja, atau area yang dipilih customer
create or replace function public.get_order_public(p_order_id uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'order_no', o.order_no, 'status', o.status, 'total', o.total,
    'subtotal', o.subtotal, 'discount', o.discount,
    'created_at', o.created_at, 'customer_name', o.customer_name,
    'outlet_name', ou.name, 'table_label', t.label, 'table_area', coalesce(t.area, o.area),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'price', i.price, 'qty', i.qty, 'note', i.note))
                         from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  join public.outlets ou on ou.id = o.outlet_id
  left join public.tables t on t.id = o.table_id
  where o.id = p_order_id
$$;
