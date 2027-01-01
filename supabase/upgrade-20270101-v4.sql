-- 海运发货台账 第四轮升级 SQL（第 23 条新增两个美元费用字段）
-- 只加 2 个新列，不影响任何历史数据，可重复执行

alter table public.shipments
  add column if not exists amend_declare_fee_usd numeric(12,2),
  add column if not exists other_surcharge_usd numeric(12,2);
