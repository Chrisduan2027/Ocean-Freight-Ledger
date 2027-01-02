-- 海运发货台账 第七轮升级 SQL（第 29～30 条：按单收费字段 per_bl_rmb_fees）
-- 只新增 1 个 JSONB 列，不动任何历史数据，可重复执行（幂等）
-- 在 Supabase 网页 → SQL Editor → New query 粘贴后点 Run 即可

alter table public.shipments
  add column if not exists per_bl_rmb_fees jsonb not null default '{}'::jsonb;

-- 确认新列存在（应返回 1 行：per_bl_rmb_fees / jsonb）
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'shipments'
  and column_name = 'per_bl_rmb_fees';
