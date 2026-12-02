# TalentFlow ATS

**TalentFlow 招聘管理系统**（界面显示 **TalentFlow**，中文副标题“招聘管理系统”，技术文档简称 **TalentFlow ATS**）是一套面向企业内部招聘全流程的 Web 系统，采用 React + Vite + TypeScript 前端与 NestJS + Prisma + MySQL + Redis/BullMQ 后端。

> **首次接手 / HR 管理员请先阅读：[项目交接与管理员手册](docs/项目交接与管理员手册.md)**

---

## 当前完成状态

核心业务模块均已接入后端 API 与 MySQL 数据库；当前距离正式生产上线的主要待办集中在**企业外部系统真实联调**与**浏览器插件平台适配**。

| 业务模块 | 当前状态 | 说明 |
|---|---|---|
| 身份登录、权限与钉钉组织同步 | 已开发，待生产配置 | 支持本机开发登录、钉钉 OAuth 登录、角色/部门数据范围、敏感字段独立授权（联系方式/背调/流水）与审计日志导出；组织同步已完成基础验证。 |
| 职位、HC 与招聘需求周期 | 已开发，OA 待真实模板联调 | 支持职位编号自动生成（`MJ%06d`）、虚拟职位、关闭职位、需求级招聘周期计算与回退；钉钉 OA 招聘需求同步需配置企业真实模板 `processCode` 与字段映射。 |
| 简历入场、校招门户与邮箱轮询 | 已开发，邮箱/AI 待配真实凭据 | 支持文件上传、手工录入、Excel 批量导入、待分配池、查重合并、入场监控、来源台账、公开校招门户 `/campus`、浏览器通用导入 API 及 IMAP 多邮箱轮询。 |
| 候选人九阶段主链与人才库 | 已开发 | 支持待分配 + 九阶段主链 + 归档、职位树、保存筛选、批量动作、并发锁定、撤销、用人部门 `PASS/HOLD/REJECT` 筛选、人才库归档激活及万级数据分页查询。 |
| 面试协同、登记表、评价与日历 | 已开发，日历/听记待真实联调 | 支持多轮多人排期、改期/取消留痕、登记表模板与提交、评价互看与代填、听记链接挂载；钉钉日历写入与通知外发默认关闭，待测试租户实测后开启。 |
| Offer 六阶段、背调、入职与试用期 | 已开发，OA 待真实模板联调 | 支持 Offer 六阶段跟踪、OA 材料预览（仅简历/登记表/录用职级，不含薪资与评价）、集 A/B/C 原因统计、背调/流水私有签名存储、待入职/确认入职/HC 回写、试用期转正记录。 |
| 工作台、招聘报表与管理后台 | 已开发 | 工作台、漏斗/渠道/周期/原因报表均基于权限内真实数据统计并可下钻；管理后台支持组织、用户、敏感授权、原因集、登记表模板、AI/邮箱、导入令牌与运维审计管理。 |
| AI 简历解析 / 简历评估 / 面试评估 | 已开发，默认 Mock 模式 | 已完成通义千问（主）+ OpenAI 兼容模型（备）路由与人工复核边界；本地默认 `mock`，接入真实模型需配置 API Key 与端点。 |
| Chrome/Edge 浏览器导入扩展 | 骨架已交付，双平台待适配 | [extension/](extension/README.md) 已交付 MV3 安全骨架与通用导入对接，**尚未包含 BOSS 直聘 / 猎聘页面适配器与企业分发方案**。 |

---

## 仓库目录结构

```text
├── src/                  # 前端 React + TypeScript 页面与组件
├── backend/              # 后端 NestJS API、异步 Worker、Prisma 数据库迁移与测试
│   ├── prisma/           # 数据库 Schema、迁移历史与种子数据脚本
│   ├── scripts/          # 运维与排查脚本（邮箱检查、TLS/听记探测）
│   └── .env.example      # 后端环境变量唯一权威模板
├── extension/            # Chrome/Edge MV3 浏览器简历导入扩展（骨架阶段）
├── scripts/              # Windows 本地一键初始化与启动脚本
├── docs/                 # 交接手册、业务需求、PRD、技术设计、API 与上线清单
├── AGENTS.md             # Git 分支规范与 AI 辅助补充开发护栏
└── package.json          # 根目录常用启动、构建与数据库命令
```

---

## 快速本地启动（Windows 原生，无需 Docker）

前置依赖：**Git**、**Node.js 22**、**MySQL 8**、**Redis 7**。本地启动**无需任何第三方密钥**（钉钉/AI/邮箱/OSS 默认为本地 Mock 或安全关闭状态），只需要你本机自己的 MySQL 密码。详细安装与故障速查见 [本地开发运行手册](docs/ats-本地开发运行手册.md)。

```powershell
# 1. 拉取代码并切换到开发分支
git clone https://github.com/kirin170/hr.git
cd hr
git switch dev

# 2. 一键初始化（自动装依赖、生成本机随机密钥、引导填本机 MySQL 密码并建表）
npm run local:setup

# 3. 一键启动（自动弹出 Web / API / Worker 三个运行窗口）
npm run local:start
```

- 前端访问地址：`http://localhost:4173`（本地开发默认管理员：账号 `admin` / 密码 `admin`，仅限本地使用）
- 后端 API 地址：`http://localhost:3000`
- 公开校招投递门户：`http://localhost:4173/campus`

---

## 质量检查命令

每次补充开发或提交代码前，建议在仓库根目录运行以下检查：

```powershell
npm run db:validate
npm run typecheck --prefix backend
npm run lint --prefix backend
npm test --prefix backend
npm run test:e2e --prefix backend
npm run test:extension
npm run build:api
npm run build
```

---

## 文档导航

- **HR 管理员 / 接手总览**：[项目交接与管理员手册](docs/项目交接与管理员手册.md)
- **全部文档索引与规则**：[文档中心](docs/README.md)
- **上线前阻断项与发布检查**：[上线清单与发布准备](docs/ats-025-上线清单.md)
- **AI 协作与分支规范**：[AGENTS.md](AGENTS.md)
