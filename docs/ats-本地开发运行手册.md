# TalentFlow ATS 本地开发运行手册

本文说明如何在 Windows 原生环境（不使用 Docker）启动当前项目、初始化空数据库并进行日常检查。

> **重要提醒**：第 3 节的数据库初始化命令仅适用于**新建的空数据库**；若数据库里已有业务数据，切勿重新执行初始化，改用 `npm run db:migrate:deploy` 做增量迁移前先备份。

---

## 1. 环境要求

- **操作系统**：Windows（使用 PowerShell 终端）
- **Git**：用于拉取和提交代码
- **Node.js 22**（项目基线为 Node.js 22 / npm 10）
- **MySQL 8**（本地服务已启动）
- **Redis 7**（本地服务已启动）

打开 PowerShell 检查本地运行时是否就绪：

```powershell
node --version
npm --version
mysql --version
redis-cli ping
```

预期：`node --version` 显示 `v22.x`，`redis-cli ping` 返回 `PONG`。

---

## 2. 安装依赖与配置环境变量

在项目根目录打开 PowerShell 执行：

```powershell
npm ci
npm ci --prefix backend
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

用编辑器打开 `backend/.env`，本机首次运行至少确认以下几项：

- `DATABASE_URL`：改成本机 MySQL 的账号、密码和库名（如 `mysql://root:你的密码@127.0.0.1:3306/talentflow`）。
- `REDIS_URL`：本机 Redis 地址，默认 `redis://127.0.0.1:6379`。
- `JWT_ACCESS_SECRET`、`REFRESH_TOKEN_PEPPER`：各自使用至少 32 字节的随机字符串。
- `APP_ENV=local`、`LOCAL_AUTH_ENABLED=true`、`LOCAL_ADMIN_IDENTIFIER=admin`、`LOCAL_AUTH_SECRET=admin`：开启本机专用管理员登录（**切勿用于共享或生产环境**）。

可用 PowerShell 一键生成随机密钥：

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

如需在本机测试钉钉 OAuth、真实邮箱或真实 AI 模型，请参考 [backend/.env.example](../backend/.env.example) 中的中文注释逐项填写；**切勿将 `backend/.env` 提交到 Git**。

---

## 3. 创建空数据库并初始化

仅对新建空库执行。先创建数据库 `talentflow`：

```powershell
mysql -u root -p -e "CREATE DATABASE talentflow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
```

确认 `backend/.env` 里的 `DATABASE_URL` 指向该库后，在仓库根目录运行：

```powershell
npm run db:setup
```

该命令会依次生成 Prisma Client、执行全部数据库迁移，并写入默认权限、四个基础角色（`ADMIN`、`RECRUITER`、`HIRING_MANAGER`、`INTERVIEWER`）以及本机管理员账号 `admin / admin`。

---

## 4. 启动 Web、API 与异步 Worker

在仓库根目录打开 **三个独立的 PowerShell 窗口**，分别运行：

```powershell
# 窗口 1：启动前端页面
npm run dev:web
```

```powershell
# 窗口 2：启动后端 API
npm run dev:api
```

```powershell
# 窗口 3：启动异步队列 Worker（简历解析、AI 评估、邮箱轮询与提醒扫描）
npm run dev:worker
```

启动完成后：
- 浏览器访问：`http://localhost:4173`（使用本机账号 `admin` / `admin` 登录）
- 校招投递门户：`http://localhost:4173/campus`
- 快速检查 API 是否正常：
  ```powershell
  Invoke-RestMethod 'http://localhost:3000/'
  ```
  应返回 `Hello World!`。

> **注意主机名一致性**：本机请始终访问 `http://localhost:4173`，不要与 `http://127.0.0.1:4173` 混用；浏览器 Cookie 按主机名隔离，混用会导致刷新令牌或钉钉回调登录失败。

---

## 5. 常用质量检查命令

每次补充开发或提交代码前，在仓库根目录按需运行：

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

## 6. 常见故障速查

| 现象 | 常见原因 | 处理办法 |
|---|---|---|
| API 启动报数据库连接失败 | MySQL 服务未启动或 `DATABASE_URL` 密码/库名错误 | 启动 Windows 中的 MySQL80 服务，核对 `backend/.env` 中账号密码 |
| Worker 启动报错或解析任务一直排队 | Redis 服务未启动或未开启第 3 个终端 `npm run dev:worker` | 运行 `redis-cli ping` 确认返回 `PONG`，确保 Worker 终端在运行 |
| 端口被占用（`EADDRINUSE` 3000 或 4173） | 上一次启动的终端窗口未关闭 | 关闭旧的 PowerShell 窗口，或重启后再启动 |
| 钉钉登录后跳回登录页 | 混用了 `localhost` 和 `127.0.0.1`，或开放平台回调地址不一致 | 统一使用 `localhost`，核对 `DINGTALK_REDIRECT_URI` 与钉钉后台完全一致 |
| 修改数据库结构后代码报字段不存在 | 未重新生成 Prisma Client 或未重启 API/Worker | 停掉 API/Worker，运行 `npm run db:generate` 与 `npm run db:migrate`，再重启 |
| 前端拉不到数据、报 401 | 登录会话过期或后端未启动 | 确认 `dev:api` 正在运行，重新登录即可 |

---

## 7. 当前默认模式与边界提醒

- **业务页面均已连接真实后端数据库**（候选人九阶段、职位/招聘需求、简历入场/校招/邮箱、面试、Offer/背调、入职/试用期、人才库、工作台/报表、管理后台）。
- **外部集成默认处于安全关闭/Mock 状态**：在未配置真实企业凭据与显式开启开关前，AI 为 `mock` 模式、邮箱为 `mock` 模式、钉钉日历写入与工作通知外发均为 `false`，不会误发真实消息或日历邀请。
- **浏览器插件**：[extension/](../extension/README.md) 仅包含通用安全骨架，BOSS 直聘与猎聘页面适配器尚待开发。
- 更多管理员操作、高危开关警示与后续联调清单见 [项目交接与管理员手册](项目交接与管理员手册.md) 与 [上线清单](ats-025-上线清单.md)。
