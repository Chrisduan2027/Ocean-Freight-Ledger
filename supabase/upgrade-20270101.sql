-- =============================================================
-- 海运发货台账 2027-01-01 升级脚本（在 Supabase SQL Editor 中执行一次即可）
-- 可重复执行，不会删除现有业务数据
-- =============================================================

-- 1. 新增字段
alter table public.customers
  add column if not exists status text not null default 'active';

alter table public.shipments
  add column if not exists rmb_fee numeric(12,2),
  add column if not exists usd_fee numeric(12,2),
  add column if not exists container_details jsonb not null default '[]'::jsonb;

-- 兼容已有历史数据：如果 container_details 为空但 container_types 有值，自动汇总成数量明细
update public.shipments
set container_details = sub.details
from (
  select id, jsonb_agg(jsonb_build_object('type', t, 'qty', cnt) order by t) as details
  from (
    select id, t, count(*)::int as cnt
    from (
      select id, unnest(container_types) as t
      from public.shipments
      where (container_details is null or container_details = '[]'::jsonb)
        and container_types is not null and array_length(container_types, 1) > 0
    ) u
    group by id, t
  ) g
  group by id
) sub
where sub.id = public.shipments.id;

-- 客户状态约束
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'customers_status_check') then
    alter table public.customers add constraint customers_status_check check (status in ('active', 'disabled'));
  end if;
end $$;

-- 2. 用户角色表（关联 Supabase Auth 用户）
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  role text not null check (role in ('sales', 'operator')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_key on public.profiles (lower(username));

-- updated_at 触发器
create or replace function public.update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists update_profiles_updated_at on public.profiles;
create trigger update_profiles_updated_at
  before update on public.profiles
  for each row execute function public.update_updated_at_column();

-- 3. 收紧数据库直连权限（重要：关闭匿名直连，所有读写统一走网页服务端 API）
alter table public.customers enable row level security;
alter table public.shipments enable row level security;
alter table public.profiles enable row level security;

-- 删除旧的匿名策略
drop policy if exists "Allow anonymous read" on public.customers;
drop policy if exists "Allow anonymous insert" on public.customers;
drop policy if exists "Allow anonymous update" on public.customers;
drop policy if exists "Allow anonymous delete" on public.customers;

drop policy if exists "Allow anonymous read" on public.shipments;
drop policy if exists "Allow anonymous insert" on public.shipments;
drop policy if exists "Allow anonymous update" on public.shipments;
drop policy if exists "Allow anonymous delete" on public.shipments;

-- 回收 anon / 普通登录用户在 REST API 下的表权限（服务端使用 service_role 访问，不受此限制）
revoke all on table public.customers from anon, authenticated;
revoke all on table public.shipments from anon, authenticated;
revoke all on table public.profiles from anon, authenticated;

-- 完成提示
select '升级完成：字段已补齐，匿名直连已关闭' as result;
