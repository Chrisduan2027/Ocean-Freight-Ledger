# 海运发货台账 - Ocean Freight Ledger

海运发货台账管理系统，用于管理海运发货信息、客户资料和业务统计。

## 功能特性

- 📦 **发货单管理** - 录入、查看、编辑海运发货信息
- 👥 **客户管理** - 维护客户资料和联系方式
- 📊 **统计报表** - 业务数据可视化分析
- 🔍 **搜索筛选** - 快速查找发货记录
- 📱 **响应式设计** - 支持桌面和移动设备

## 技术栈

- **前端**: Next.js 14 + React + TypeScript + Tailwind CSS
- **数据库**: PostgreSQL (Supabase)
- **ORM**: Prisma
- **部署**: Vercel

## 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/Chrisduan2027/Ocean-Freight-Ledger.git
cd Ocean-Freight-Ledger
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

复制 `.env.local.example` 为 `.env.local`，并填入你的 Supabase 配置：

```bash
cp .env.local.example .env.local
```

编辑 `.env.local`：
```env
NEXT_PUBLIC_SUPABASE_URL=你的Supabase项目URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=你的Supabase匿名密钥
DATABASE_URL=你的数据库连接字符串
```

### 4. 初始化数据库

```bash
npx prisma generate
npx prisma migrate dev
```

### 5. 启动开发服务器

```bash
npm run dev
```

访问 http://localhost:3000

## 部署到 Vercel

1. 推送代码到 GitHub
2. 在 [Vercel](https://vercel.com) 导入项目
3. 配置环境变量
4. 自动部署

## 数据模型

### 客户 (Customer)
- 名称、联系人、电话、邮箱、地址

### 发货单 (Shipment)
- 提单号、船名、船东
- 客户关联
- 录入日期、船期、目的港
- 品名、出单方式、装载类型
- 单据状态、支付状态、收款状态
- 货柜类型（多选）
- 备注

## 开发计划

- [x] 基础页面结构
- [x] 发货单表单
- [x] 发货列表
- [x] 客户管理
- [x] 统计报表（基础框架）
- [ ] 连接 Supabase 数据库
- [ ] 实现真实 CRUD 操作
- [ ] 用户认证
- [ ] 数据导出功能
- [ ] 图表可视化

## 许可证

MIT
