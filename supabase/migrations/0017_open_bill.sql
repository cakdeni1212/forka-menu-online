-- Open bill / tahan transaksi:
-- pesanan pending bisa ditambah item atau dikurangi sebelum dibayar.

create or replace function public._recalc_order_total(p_order_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.orders o
     set subtotal = coalesce((select sum(price * qty) from public.order_items where order_id = o.id), 0),
         total    = coalesce((select sum(price * qty) from public.order_items where order_id = o.id), 0)
   where o.id = p_order_id
$$;
revoke execute on function public._recalc_order_total(uuid) from public, anon, authenticated;

-- Tambah item ke bill yang belum dibayar (item sama + catatan sama digabung qty-nya)
create or replace function public.add_order_items(p_order_id uuid, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order   public.orders;
  v_item    jsonb;
  v_product public.products;
  v_qty     int;
  v_note    text;
  v_exist   public.order_items;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan'; end if;
  if not public.can_access_outlet(v_order.outlet_id) then raise exception 'Tidak punya akses'; end if;
  if v_order.status <> 'pending' then raise exception 'Bill sudah dibayar / dibatalkan'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Belum ada item yang ditambah';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then raise exception 'Jumlah item tidak valid'; end if;
    v_note := left(nullif(trim(v_item->>'note'), ''), 120);
    select * into v_product from public.products
     where id = (v_item->>'product_id')::uuid and outlet_id = v_order.outlet_id;
    if not found then raise exception 'Menu tidak ditemukan'; end if;

    select * into v_exist from public.order_items
     where order_id = p_order_id and product_id = v_product.id
       and coalesce(note, '') = coalesce(v_note, '') and qty + v_qty <= 99
     limit 1;
    if found then
      update public.order_items set qty = qty + v_qty where id = v_exist.id;
    else
      insert into public.order_items (order_id, product_id, name, price, qty, note)
      values (p_order_id, v_product.id, v_product.name, v_product.price, v_qty, v_note);
    end if;
  end loop;

  perform public._recalc_order_total(p_order_id);
  select * into v_order from public.orders where id = p_order_id;
  return jsonb_build_object('id', v_order.id, 'order_no', v_order.order_no, 'total', v_order.total);
end $$;

-- Ubah qty satu item di bill (0 = hapus). Item terakhir tidak bisa dihapus — batalkan pesanannya.
create or replace function public.set_order_item_qty(p_item_id uuid, p_qty int)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_item  public.order_items;
  v_order public.orders;
begin
  select * into v_item from public.order_items where id = p_item_id;
  if not found then raise exception 'Item tidak ditemukan'; end if;
  select * into v_order from public.orders where id = v_item.order_id for update;
  if not public.can_access_outlet(v_order.outlet_id) then raise exception 'Tidak punya akses'; end if;
  if v_order.status <> 'pending' then raise exception 'Bill sudah dibayar / dibatalkan'; end if;
  if p_qty is null or p_qty < 0 or p_qty > 99 then raise exception 'Jumlah item tidak valid'; end if;

  if p_qty = 0 then
    if (select count(*) from public.order_items where order_id = v_order.id) <= 1 then
      raise exception 'Ini item terakhir. Kalau mau dihapus, batalkan pesanannya.';
    end if;
    delete from public.order_items where id = p_item_id;
  else
    update public.order_items set qty = p_qty where id = p_item_id;
  end if;

  perform public._recalc_order_total(v_order.id);
  select * into v_order from public.orders where id = v_order.id;
  return jsonb_build_object('id', v_order.id, 'total', v_order.total);
end $$;

-- Ganti nama / catatan bill (biar gampang dicari: "Meja 5", "Budi jaket merah")
create or replace function public.rename_order(p_order_id uuid, p_customer_name text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pesanan tidak ditemukan'; end if;
  if not public.can_access_outlet(v_order.outlet_id) then raise exception 'Tidak punya akses'; end if;
  if v_order.status <> 'pending' then raise exception 'Bill sudah dibayar / dibatalkan'; end if;
  update public.orders set customer_name = left(nullif(trim(p_customer_name), ''), 60) where id = p_order_id;
end $$;

revoke execute on function public.add_order_items(uuid, jsonb) from public, anon;
revoke execute on function public.set_order_item_qty(uuid, int) from public, anon;
revoke execute on function public.rename_order(uuid, text) from public, anon;
grant execute on function public.add_order_items(uuid, jsonb) to authenticated;
grant execute on function public.set_order_item_qty(uuid, int) to authenticated;
grant execute on function public.rename_order(uuid, text) to authenticated;
