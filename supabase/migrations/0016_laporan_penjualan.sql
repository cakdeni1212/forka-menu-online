-- =====================================================================
-- Forka Menu Online - Laporan penjualan (harian, kategori, produk)
-- Jalankan SETELAH 0015_import_majoo.sql. Aman dijalankan ulang.
--
-- sales_report(outlet, dari, sampai) -> jsonb:
--   days[]      : per tanggal  -> trx, qty, omzet, tunai, qris, lain, hpp
--   categories[]: per kategori -> qty, omzet, hpp
--   products[]  : per produk   -> qty, omzet, hpp, trx
--   totals      : ringkasan + jumlah item yang belum punya HPP
-- HPP per baris = order_items.cost (dicatat saat lunas) kalau ada,
-- kalau tidak = HPP produk saat ini x qty. Pesanan batal tidak dihitung.
-- =====================================================================

create or replace function public.sales_report(p_outlet_id uuid, p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = public as $$
  with o as (
    select o.* from public.orders o
     where o.status = 'paid'
       and (p_outlet_id is null or o.outlet_id = p_outlet_id)
       and o.business_date between p_from and p_to
       and (case when p_outlet_id is null then public.current_staff_role() = 'owner' else public.can_manage_outlet(p_outlet_id) end)
  ), it as (
    select oi.order_id, o.business_date, oi.qty, oi.price * oi.qty as omzet,
           coalesce(p.name, oi.name) as name, oi.product_id,
           coalesce(c.name, 'Lainnya') as category,
           coalesce(oi.cost::numeric, public.product_hpp(oi.product_id) * oi.qty) as hpp
      from public.order_items oi
      join o on o.id = oi.order_id
      left join public.products p on p.id = oi.product_id
      left join public.categories c on c.id = p.category_id
  ), d as (
    select o.business_date as date, count(*) as trx, sum(o.total) as omzet,
           sum(o.total) filter (where o.payment_method = 'cash') as tunai,
           sum(o.total) filter (where o.payment_method = 'qris') as qris,
           sum(o.total) filter (where o.payment_method not in ('cash', 'qris') or o.payment_method is null) as lain,
           sum(o.discount) as diskon
      from o group by o.business_date
  ), di as (
    select business_date as date, sum(qty) as qty, sum(hpp) as hpp, sum(qty) filter (where hpp is null) as no_hpp
      from it group by business_date
  )
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object(
        'date', d.date, 'trx', d.trx, 'omzet', d.omzet, 'tunai', coalesce(d.tunai, 0), 'qris', coalesce(d.qris, 0),
        'lain', coalesce(d.lain, 0), 'diskon', coalesce(d.diskon, 0), 'qty', coalesce(di.qty, 0),
        'hpp', round(coalesce(di.hpp, 0)), 'no_hpp', coalesce(di.no_hpp, 0)) order by d.date desc)
      from d left join di on di.date = d.date), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(x order by (x->>'omzet')::numeric desc) from (
        select jsonb_build_object('name', category, 'qty', sum(qty), 'omzet', sum(omzet), 'hpp', round(coalesce(sum(hpp), 0)),
                                  'no_hpp', coalesce(sum(qty) filter (where hpp is null), 0)) x
          from it group by category) s), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('name', name, 'product_id', product_id, 'category', category, 'qty', sum(qty), 'omzet', sum(omzet),
                                  'hpp', round(sum(hpp)), 'trx', count(distinct order_id)) x
          from it group by name, product_id, category order by sum(qty) desc) s), '[]'::jsonb),
    'totals', jsonb_build_object(
        'trx', (select count(*) from o), 'omzet', coalesce((select sum(total) from o), 0),
        'tunai', coalesce((select sum(total) from o where payment_method = 'cash'), 0),
        'qris', coalesce((select sum(total) from o where payment_method = 'qris'), 0),
        'qty', coalesce((select sum(qty) from it), 0), 'hpp', round(coalesce((select sum(hpp) from it), 0)),
        'no_hpp_qty', coalesce((select sum(qty) from it where hpp is null), 0),
        'days', (select count(*) from d))
  )
$$;
revoke execute on function public.sales_report(uuid, date, date) from public, anon;
grant execute on function public.sales_report(uuid, date, date) to authenticated;
