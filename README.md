# 鼎新货运代理台账系统 - Ocean Freight Ledger

海运发货管理系统，线上地址：`https://www.tinshin.tech`。

## 功能特性

- 🔐 **用户登录与角色权限**（业务员 / 操作员）
  - 用户名 + 密码登录（基于 Supabase Auth）
  - **业务员**：全部字段可见可编辑，含用户管理（新增用户、改角色、重置密码、启用/停用账号）
  - **操作员**：隐藏 RMB 费用、USD 费用、支付状态、收款状态（前端和后端 API 双重过滤）
  - 密码规则：至少 8 位，含大小写字母、数字和特殊字符
- 👥 **客户管理**
  - 新增、编辑、启用/停用（不做删除，通过状态管理）
  - 新建发货单页支持「+ 新客户」快速新增客户
- 📦 **发货单管理**
  - 新建、编辑；不做前台删除，通过单据状态管理（含“已取消”）
  - 新建时隐藏支付/收款状态，默认分别为「未支付」「未收款」
  - 货柜类型 + 数量明细（如 40HQ×2、20GP×1）
- 📊 **真实数据统计**：首页与统计报表按数据库实时统计（操作员不展示金额数据）
- 🔒 **服务端统一鉴权**：数据库关闭匿名直连，所有数据读写经 Next.js 服务端 API 校验身份与角色

## 技术栈

- Next.js 14 (App Router) + React + TypeScript + Tailwind CSS
- Supabase (Auth + PostgreSQL)，服务端使用 `@supabase/ssr` + `service_role`
- 部署：Vercel（绑定 GitHub 自动部署）

## 环境变量

见 `.env.local.example`（`.env.local` 已加入 `.gitignore`，不会提交到 GitHub）：

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # 服务端专用，绝不放到浏览器
```

## 数据库升级

在 Supabase → SQL Editor 执行 `supabase/upgrade-20270101.sql`（可重复执行，不删现有数据）。

## 本地运行

```bash
npm install
# 配置 .env.local（含 SUPABASE_SERVICE_ROLE_KEY）
npm run dev
```

## 创建初始管理员 / 重置账号

执行 SQL 升级后，在本地配置好 `.env.local`，运行：

```bash
node scripts/bootstrap-user.mjs <用户名> <密码> sales
```

或在业务员账号登录后，直接通过网页「用户管理」新增账号。
