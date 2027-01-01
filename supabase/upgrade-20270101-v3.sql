-- =============================================================
-- 海运发货台账 第三轮升级 SQL（2027-01-01 v3）
-- 在 Supabase → SQL Editor 中执行一次即可（可重复执行，不会删除或修改历史数据）
-- =============================================================

-- 新增业务字段（所有角色可见）
alter table public.shipments
  add column if not exists customer_contact text,
  add column if not exists manifest_qty integer,
  add column if not exists bl_qty integer,
  add column if not exists customs_declared boolean not null default false,
  add column if not exists customs_qty integer,
  add column if not exists is_stuffed boolean not null default false,
  add column if not exists yard_address text,
  add column if not exists is_factory_stuff boolean not null default false,
  add column if not exists factory_address text;

-- 新增费用字段（仅业务员可见，服务端接口做权限过滤）
alter table public.shipments
  add column if not exists declare_fee_usd numeric(12,2),
  add column if not exists container_fees jsonb not null default '[]'::jsonb;

-- 约束（非负整数、非负金额）
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shipments_manifest_qty_check') then
    alter table public.shipments add constraint shipments_manifest_qty_check check (manifest_qty is null or manifest_qty >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shipments_bl_qty_check') then
    alter table public.shipments add constraint shipments_bl_qty_check check (bl_qty is null or bl_qty >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shipments_customs_qty_check') then
    alter table public.shipments add constraint shipments_customs_qty_check check (customs_qty is null or customs_qty >= 1);
  end if;
end $$;

select '第三轮升级完成：新增业务字段与费用明细字段已就绪' as result;
