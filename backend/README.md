# Backend

仓库级 Windows 本地开发、数据库初始化与前端启动说明见 [本地开发运行手册](../docs/ats-本地开发运行手册.md)；HR 管理员与整体交接说明见 [项目交接与管理员手册](../docs/项目交接与管理员手册.md)。本文补充后端架构、迁移与核心运维细节。

## 技术栈

- NestJS + TypeScript（ESM）
- Prisma + MySQL 8
- BullMQ + Redis 7
- Vitest / Supertest / Oxlint

## 本地运行

在仓库根目录安装前后端依赖，并复制环境变量模板：

```powershell
npm ci
npm ci --prefix backend
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

编辑 `backend/.env`，填入本机 MySQL 连接串（`DATABASE_URL`）、至少 32 字节的随机 `JWT_ACCESS_SECRET` 和 `REFRESH_TOKEN_PEPPER`。完整变量定义以 [backend/.env.example](.env.example) 为准。

首次启动先创建空库 `talentflow` 并确认 MySQL、Redis 已启动，再初始化：

```powershell
npm run db:setup
```

`db:setup` 会生成 Prisma Client、应用全部迁移并写入默认权限与 `ADMIN`、`RECRUITER`、`HIRING_MANAGER`、`INTERVIEWER` 四个角色。仅当 `APP_ENV=local` 且 `LOCAL_AUTH_ENABLED=true` 时，种子脚本才会创建本机管理员（默认 `admin/admin`）；**此账号严禁用于共享或生产环境**。

### 生产环境初始化管理员

生产环境关闭 `LOCAL_AUTH_ENABLED`，通过配置一次性 `INITIAL_ADMIN_SECRET` 调用 `POST /api/v1/auth/bootstrap` 创建首位真实钉钉管理员，成功后立即从运行环境移除 `INITIAL_ADMIN_SECRET`：

```json
{
  "setupToken": "${INITIAL_ADMIN_SECRET}",
  "displayName": "系统管理员",
  "identityProvider": "DINGTALK",
  "identitySubject": "已核验的钉钉用户 ID"
}
```

### 三进程启动

Web、API、异步 Worker 为独立进程：

```powershell
# 开发环境（在仓库根目录分三个终端运行）
npm run dev:web
npm run dev:api
npm run dev:worker

# 生产环境（构建后运行）
npm --prefix backend run start:prod
npm --prefix backend run start:worker
```

> API 进程不会消费异步队列；简历解析、AI 评估、定时邮箱轮询、入职保温与钉钉同步队列均依赖 Worker 进程与 Redis。

## 数据库迁移

迁移历史保存在 `backend/prisma/migrations/`（当前已含 24 个前向迁移）。

- 修改 `prisma/schema.prisma` 后，使用 `npm run db:migrate` 创建并应用新迁移；**已提交的迁移文件严禁修改或删除**。
- CI 与生产部署使用 `npm run db:migrate:deploy`，并用 `npm run db:migrate:status` 核对状态。
- 本仓库迁移为前向脚本（无 down 脚本），生产升级前务必先备份数据库。

## 核心后端模块概览

完整接口路径、权限点与错误码见 [API 契约与错误码参考](../docs/ats-API契约与错误码参考-v1.0.md)。

- **认证与权限（`auth/`、`authz/`、`audit/`）**：JWT（15 分钟）+ HttpOnly Refresh Cookie 轮换、角色权限点、部门数据范围、敏感字段/材料独立授权（联系方式、背调、银行流水）与审计日志查询导出。
- **职位与招聘需求（`jobs/`、`requisitions/`）**：职位编号 `MJ%06d`、虚拟职位、HC 管理、招聘需求 OA 同步与需求级招聘周期统计。
- **简历入场、校招、邮箱与扩展导入（`intake/`、`campus/`、`mail/`、`browser-import/`）**：文件上传校验、手工/Excel 批量导入、待分配池、查重合并、公开校招门户、IMAP 多邮箱轮询与短期系统令牌导入 API。
- **候选人主链、人才库、面试、Offer 与入职（`candidates/`、`interviews/`、`offers/`）**：九阶段状态机、并发锁定、撤销、部门筛选、人才库万级分页、多轮多人面试/登记表/评价/听记链接、Offer 六阶段、背调、待入职/入职/试用期转正。
- **钉钉集成与 AI（`dingtalk/`、`ai/`）**：钉钉 OAuth、组织架构同步、日历忙闲与同步队列、工作通知扫描/投递、OA 需求与录用审批、听记 `dws` 通道；AI 三场景（简历解析/简历评估/面试评估）主备路由与人工复核边界。
- **附件私有存储与到期清理（`storage/`、`retention/`）**：本地磁盘或阿里云 OSS 私有 Bucket，按 SHA-256 去重，统一经短期签名 URL 访问并记审计；通过 `npm run retention:purge` 清理到期文件。
- **报表与管理后台配置（`reports/`、`settings/`）**：工作台汇总、漏斗/渠道/周期/原因可下钻报表，以及原因集、登记表模板、AI/邮箱与运维配置管理。

## 运维排查脚本（`backend/scripts/`）

- `npm --prefix backend run mail:check`（`mail-check.mjs`）：检查 IMAP 邮箱连通性与认证。
- `node backend/scripts/mail-status.mjs`：查看当前邮箱轮询状态。
- `node backend/scripts/ats020-minutes-probe.mjs`：探测部署机钉钉听记 `dws` CLI 可用性。
- `node backend/scripts/tls-probe.mjs`：探测企业网络 TLS/证书链路。

## 质量门禁

```powershell
npm run db:validate
npm run typecheck --prefix backend
npm run lint --prefix backend
npm test --prefix backend
npm run test:e2e --prefix backend
npm run build:api
```

GitHub Actions（`.github/workflows/ci.yml`）会在临时 MySQL 8 和 Redis 7 环境中自动执行 Schema 校验、迁移、类型检查、Lint、测试、前后端构建以及 Gitleaks 密钥扫描。
