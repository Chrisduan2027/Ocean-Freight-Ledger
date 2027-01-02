-- =============================================================
-- 海运发货台账 第五轮升级 SQL（第 24～26 条：费用状态 + 付款信息）
-- 执行位置：Supabase 网页后台 → SQL Editor → New query → 粘贴本文件全部内容 → Run
-- 可重复执行（幂等），不会删除或修改任何现有业务数据。
-- 说明：
--   1) 「付款状态」与发货列表原「支付」列共用现有 payment_status 字段（未付款/部分付款/已付款），
--      因此天然双向联动，无需新增重复列，历史支付状态自动沿用。
--   2) 「单据状态」沿用现有 doc_status 字段（待处理/处理中/完成/已取消），值不变，仅界面文案调整。
-- =============================================================

alter table public.shipments
  add column if not exists fee_status text not null default 'processing',
  add column if not exists pay_rmb_total numeric(12,2),
  add column if not exists pay_usd_total numeric(12,2),
  add column if not exists pay_rmb_other numeric(12,2),
  add column if not exists pay_usd_other numeric(12,2),
  add column if not exists pay_remark text,
  add column if not exists pay_detail_remark text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shipments_fee_status_check') then
    alter table public.shipments
      add constraint shipments_fee_status_check check (fee_status in ('processing', 'completed'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'shipments_pay_rmb_total_check') then
    alter table public.shipments
      add constraint shipments_pay_rmb_total_check check (pay_rmb_total is null or pay_rmb_total >= 0);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'shipments_pay_usd_total_check') then
    alter table public.shipments
      add constraint shipments_pay_usd_total_check check (pay_usd_total is null or pay_usd_total >= 0);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'shipments_pay_rmb_other_check') then
    alter table public.shipments
      add constraint shipments_pay_rmb_other_check check (pay_rmb_other is null or pay_rmb_other >= 0);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'shipments_pay_usd_other_check') then
    alter table public.shipments
      add constraint shipments_pay_usd_other_check check (pay_usd_other is null or pay_usd_other >= 0);
  end if;
end $$;

-- 确认新列已就绪
select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'shipments'
  and column_name in (
    'fee_status', 'pay_rmb_total', 'pay_usd_total', 'pay_rmb_other', 'pay_usd_other', 'pay_remark', 'pay_detail_remark'
  )
order by column_name;
