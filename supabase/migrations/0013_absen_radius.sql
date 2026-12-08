-- =====================================================================
-- Forka Menu Online - Absen hanya di radius outlet (geofence)
-- Jalankan SETELAH 0012_shift_gaji.sql. Aman dijalankan ulang.
--
-- - Outlet punya titik lokasi (lat/lng) + radius meter + saklar aktif.
-- - clock_attendance sekarang menerima lokasi perangkat. Kalau geofence aktif,
--   absen ditolak bila di luar radius (+ toleransi akurasi GPS, maks 50 m).
-- - Jarak & akurasi tiap absen disimpan untuk bukti.
-- =====================================================================

alter table public.outlets
  add column if not exists geo_lat double precision,
  add column if not exists geo_lng double precision,
  add column if not exists geo_radius_m int not null default 100 check (geo_radius_m between 20 and 2000),
  add column if not exists geo_enabled boolean not null default false;
grant select (geo_lat, geo_lng, geo_radius_m, geo_enabled) on public.outlets to authenticated;

alter table public.attendance
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists accuracy_m int,
  add column if not exists distance_m int;

-- Jarak dua titik (meter), rumus haversine
create or replace function public.geo_distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- Admin/owner: atur lokasi & radius absen
create or replace function public.set_outlet_geofence(p_outlet_id uuid, p_lat double precision, p_lng double precision, p_radius_m int, p_enabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_outlet(p_outlet_id) then raise exception 'Khusus admin/owner outlet ini'; end if;
  if p_enabled and (p_lat is null or p_lng is null) then raise exception 'Tentukan titik lokasi outlet dulu'; end if;
  if p_lat is not null and (p_lat not between -90 and 90 or p_lng not between -180 and 180) then raise exception 'Koordinat tidak valid'; end if;
  update public.outlets
     set geo_lat = p_lat, geo_lng = p_lng, geo_radius_m = coalesce(p_radius_m, 100), geo_enabled = p_enabled
   where id = p_outlet_id;
end $$;
revoke execute on function public.set_outlet_geofence(uuid, double precision, double precision, int, boolean) from public, anon;
grant execute on function public.set_outlet_geofence(uuid, double precision, double precision, int, boolean) to authenticated;

-- Absen dengan lokasi (versi lama tanpa lokasi dihapus supaya tidak bisa dipakai untuk melewati radius)
drop function if exists public.clock_attendance(uuid, text, text);
create or replace function public.clock_attendance(
  p_outlet_id  uuid,
  p_pin        text,
  p_photo_path text,
  p_lat        double precision default null,
  p_lng        double precision default null,
  p_accuracy   double precision default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  info jsonb;
  rec  public.attendance;
  o    public.outlets;
  dist double precision;
begin
  info := public.attendance_check_pin(p_outlet_id, p_pin);
  if nullif(p_photo_path, '') is null then raise exception 'Selfie wajib diambil'; end if;
  if split_part(p_photo_path, '/', 1) <> p_outlet_id::text then raise exception 'Lokasi foto tidak valid'; end if;

  select * into o from public.outlets where id = p_outlet_id;
  if p_lat is not null and p_lng is not null and o.geo_lat is not null then
    dist := public.geo_distance_m(o.geo_lat, o.geo_lng, p_lat, p_lng);
  end if;
  if o.geo_enabled then
    if p_lat is null or p_lng is null then
      raise exception 'Lokasi tidak terbaca. Nyalakan GPS / izinkan akses lokasi, lalu coba lagi';
    end if;
    if dist > o.geo_radius_m + least(coalesce(p_accuracy, 0), 50) then
      raise exception 'Kamu di luar area % (± % m dari outlet). Absen hanya bisa dalam radius % m', o.name, round(dist), o.geo_radius_m;
    end if;
  end if;

  insert into public.attendance (employee_id, outlet_id, type, photo_path, device_staff, lat, lng, accuracy_m, distance_m)
  values ((info->>'employee_id')::uuid, p_outlet_id, (info->>'next_type')::public.attendance_type, p_photo_path, auth.uid(),
          p_lat, p_lng, round(p_accuracy)::int, round(dist)::int)
  returning * into rec;

  return jsonb_build_object('name', info->>'name', 'type', rec.type, 'at', rec.created_at, 'distance_m', rec.distance_m);
end $$;
revoke execute on function public.clock_attendance(uuid, text, text, double precision, double precision, double precision) from public, anon;
grant execute on function public.clock_attendance(uuid, text, text, double precision, double precision, double precision) to authenticated;
