-- =====================================================================
-- Forka Menu Online - Shift, jadwal, keterlambatan, lembur, penggajian
-- Jalankan SETELAH 0011_nota_pengeluaran.sql. Aman dijalankan ulang.
--
-- - shifts            : daftar shift per outlet (Pagi 08:00-16:00, ...)
-- - employees         : + gaji pokok bulanan & shift default
-- - shift_schedule    : pengecualian per tanggal (ganti shift / libur)
-- - payroll_settings  : tarif lembur & aturan denda telat per outlet
-- - payslips          : slip gaji per karyawan per bulan (draft / dibayar)
--
-- Telat & denda hanya DICATAT untuk laporan; tidak otomatis memotong gaji.
-- Lembur = lewat jam selesai shift x tarif per jam (jam penuh).
-- Semua hanya untuk admin/owner outlet. Kasir tidak bisa melihat gaji.
-- =====================================================================

-- Shift ---------------------------------------------------------------
create table if not exists public.shifts (
  id         uuid primary key default gen_random_uuid(),
  outlet_id  uuid not null references public.outlets(id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 30),
  start_time time not null,
  end_time   time not null,            -- boleh lebih kecil dari start (lewat tengah malam)
  is_active  boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists shifts_outlet_idx on public.shifts (outlet_id);

-- Karyawan: gaji pokok & shift default ----------------------------------
alter table public.employees
  add column if not exists base_salary int not null default 0 check (base_salary >= 0),
  add column if not exists default_shift_id uuid references public.shifts(id) on delete set null;
grant select (base_salary, default_shift_id) on public.employees to authenticated;

create or replace function public.set_employee_pay(p_employee_id uuid, p_base_salary int, p_default_shift_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_outlet uuid;
begin
  select outlet_id into v_outlet from public.employees where id = p_employee_id;
  if v_outlet is null or not public.can_manage_outlet(v_outlet) then raise exception 'Khusus admin/owner outlet ini'; end if;
  if p_base_salary is null or p_base_salary < 0 then raise exception 'Gaji pokok tidak valid'; end if;
  if p_default_shift_id is not null and not exists (select 1 from public.shifts where id = p_default_shift_id and outlet_id = v_outlet) then
    raise exception 'Shift tidak ditemukan di outlet ini';
  end if;
  update public.employees set base_salary = p_base_salary, default_shift_id = p_default_shift_id where id = p_employee_id;
end $$;
revoke execute on function public.set_employee_pay(uuid, int, uuid) from public, anon;
grant execute on function public.set_employee_pay(uuid, int, uuid) to authenticated;

-- Jadwal: pengecualian per tanggal ------------------------------------
create table if not exists public.shift_schedule (
  employee_id uuid not null references public.employees(id) on delete cascade,
  work_date   date not null,
  outlet_id   uuid not null references public.outlets(id) on delete cascade,
  shift_id    uuid references public.shifts(id) on delete cascade,  -- null = libur
  primary key (employee_id, work_date)
);
create index if not exists shift_schedule_outlet_date_idx on public.shift_schedule (outlet_id, work_date);

-- Aturan lembur & denda -------------------------------------------------
create table if not exists public.payroll_settings (
  outlet_id          uuid primary key references public.outlets(id) on delete cascade,
  overtime_rate      int not null default 10000 check (overtime_rate >= 0),     -- Rp per jam
  late_step_minutes  int not null default 5 check (late_step_minutes between 1 and 120),
  late_fine_per_step int not null default 5000 check (late_fine_per_step >= 0), -- Rp per kelipatan
  updated_at         timestamptz not null default now()
);
insert into public.payroll_settings (outlet_id) select id from public.outlets on conflict do nothing;

-- Slip gaji -------------------------------------------------------------
create table if not exists public.payslips (
  id               uuid primary key default gen_random_uuid(),
  outlet_id        uuid not null references public.outlets(id) on delete cascade,
  employee_id      uuid not null references public.employees(id) on delete cascade,
  period           date not null check (extract(day from period) = 1),  -- tanggal 1 bulan gaji
  employee_name    text not null,
  jabatan          text,
  base_salary      int not null default 0,
  work_days        int not null default 0,
  scheduled_days   int not null default 0,
  overtime_minutes int not null default 0,
  overtime_pay     int not null default 0,
  late_count       int not null default 0,
  late_minutes     int not null default 0,
  late_fine        int not null default 0,      -- info denda
  deduct_late      boolean not null default false,
  extra_amount     int not null default 0,      -- tambahan (+) / potongan (-) lain
  extra_note       text,
  total            int not null default 0,
  status           text not null default 'draft' check (status in ('draft', 'paid')),
  paid_at          timestamptz,
  expense_id       uuid references public.expenses(id) on delete set null,
  updated_at       timestamptz not null default now(),
  unique (employee_id, period)
);
create index if not exists payslips_outlet_period_idx on public.payslips (outlet_id, period);

-- RLS --------------------------------------------------------------------
alter table public.shifts           enable row level security;
alter table public.shift_schedule   enable row level security;
alter table public.payroll_settings enable row level security;
alter table public.payslips         enable row level security;

drop policy if exists shifts_manage on public.shifts;
drop policy if exists shift_schedule_manage on public.shift_schedule;
drop policy if exists payroll_settings_manage on public.payroll_settings;
drop policy if exists payslips_manage on public.payslips;
create policy shifts_manage on public.shifts for all to authenticated
  using (public.can_manage_outlet(outlet_id)) with check (public.can_manage_outlet(outlet_id));
create policy shift_schedule_manage on public.shift_schedule for all to authenticated
  using (public.can_manage_outlet(outlet_id)) with check (public.can_manage_outlet(outlet_id));
create policy payroll_settings_manage on public.payroll_settings for all to authenticated
  using (public.can_manage_outlet(outlet_id)) with check (public.can_manage_outlet(outlet_id));
create policy payslips_manage on public.payslips for all to authenticated
  using (public.can_manage_outlet(outlet_id)) with check (public.can_manage_outlet(outlet_id));

grant select, insert, update, delete on public.shifts, public.shift_schedule, public.payroll_settings, public.payslips to authenticated;
revoke all on public.shifts, public.shift_schedule, public.payroll_settings, public.payslips from anon;
