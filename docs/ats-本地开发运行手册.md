# TalentFlow ATS 本地开发运行手册

本文说明如何在 Windows 原生环境（无需 Docker）拉取代码、使用**自己的本机环境与独立密钥**完成初始化并启动系统。

> **零外部凭据即可启动**：本机开发默认关闭钉钉外发，AI / 邮箱 / 文件存储均使用本机安全默认模式。**不需要向原开发者索要任何密钥**，只需准备好你电脑自己的 MySQL 8 密码即可完整启动并体验系统。

---

## 1. 安装基础软件（首次在新电脑上执行）

请在 Windows 上安装以下 4 个基础软件（全部安装完成后重新打开 PowerShell）：

| 软件 | 推荐版本 | 获取方式与安装提示 |
|---|---|---|
| **Git** | 最新稳定版 | https://git-scm.com/download/win （一路默认下一步即可） |
| **Node.js** | **22 LTS** | https://nodejs.org/ （选择 `22.x LTS` 安装包） |
| **MySQL** | **8.0+** | https://dev.mysql.com/downloads/installer/ （安装时记好你设置的 `root` 密码，确保 MySQL 服务处于运行状态） |
| **Redis** | **7.x** | Windows 可安装 Memurai Developer（https://www.memurai.com/）或通过 WSL2 安装 Redis 7；启动后监听本机 `127.0.0.1:6379` |

在 PowerShell 中验证环境就绪：

```powershell
git --version
node --version
npm --version
redis-cli ping
```

预期：`node --version` 为 `v22.x`，`redis-cli ping` 返回 `PONG`（若暂未装 Redis，前端和基础 API 仍可先跑起来，仅异步解析/评估队列需等 Redis 启动）。

---

## 2. 一键拉取、初始化并启动（推荐，适合非 IT 接手人）

### 第一步：拉取代码并切换到开发分支
在你想存放代码的目录（例如 `D:\`）打开 PowerShell 执行：

```powershell
git clone https://github.com/kirin170/hr.git
cd hr
git switch dev
```

> 若拉取时提示无权限，请确认仓库管理员已将你的 GitHub 账号加入仓库协作者（Collaborator），或先完成 GitHub 登录认证。

### 第二步：一键初始化本机环境
```powershell
npm run local:setup
```

脚本会自动完成以下 5 件事（**不会覆盖已有的 `backend/.env`**）：
1. 检查 Node.js / MySQL / Redis 状态。
2. 自动安装前后端依赖（`npm ci`）。
3. 复制 `backend/.env.example` 生成属于你自己的 `backend/.env`，**自动生成全新随机的本机 JWT 密钥**，并提示你输入本机 MySQL 账号与密码。
4. 自动尝试创建空库 `talentflow`（若本机未配置 `mysql` 命令行，可用 MySQL Workbench 等工具手动建一个名为 `talentflow`、字符集 `utf8mb4` 的空库）。
5. 自动执行数据库建表迁移与初始化（创建默认权限、4 个基础角色及本地管理员账号 `admin / admin`）。

### 第三步：一键启动系统
```powershell
npm run local:start
```

脚本会自动弹出 3 个标题清晰的 PowerShell 窗口（API、Worker、Web）。等待 5～10 秒后：
- 浏览器访问：**`http://localhost:4173`**
- 本地开发默认管理员登录：账号 **`admin`** / 密码 **`admin`**（仅限本机开发使用）
- 公开校招投递门户：**`http://localhost:4173/campus`**
- 停止服务：直接关闭这 3 个弹出的窗口即可。

> **注意主机名一致性**：本机请始终访问 `http://localhost:4173`，不要与 `http://127.0.0.1:4173` 混用；浏览器 Cookie 按主机名隔离，混用会导致刷新令牌或钉钉回调登录失败。

---

## 3. 手动分步初始化与启动（供开发者参考）

如果不使用一键脚本，也可按以下手工步骤操作：

```powershell
# 1. 安装依赖与复制配置模板
npm ci
npm ci --prefix backend
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

编辑 `backend/.env`，填写自己的：
- `DATABASE_URL`：本机 MySQL 连接串（如 `mysql://root:你的密码@127.0.0.1:3306/talentflow`）
- `JWT_ACCESS_SECRET`、`REFRESH_TOKEN_PEPPER`：各自生成至少 32 字节随机值（可在 PowerShell 运行 `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))`）

创建空库并初始化（**仅对新建空库执行；已有业务数据的库切勿覆盖**）：

```powershell
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS talentflow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
npm run db:setup
```

分别打开三个 PowerShell 窗口运行：

```powershell
npm run dev:web
npm run dev:api
npm run dev:worker
```

快速检查 API 是否启动成功：

```powershell
Invoke-RestMethod 'http://localhost:3000/'
```

预期返回 `Hello World!`。

---

## 4. 后续接入自己的钉钉 / AI / 邮箱 / OSS 凭据

当本地基础功能跑通、准备联调外部系统时，打开 `backend/.env`，按 [backend/.env.example](../backend/.env.example) 中的中文注释填入**你们企业自己申请的凭据**即可（**切勿把 `backend/.env` 提交到 Git**）：

- **钉钉 OAuth / 组织 / 日历 / OA / 听记**：填写 `DINGTALK_*` 系列变量；高危外发开关（`DINGTALK_CALENDAR_WRITE_ENABLED`、`DINGTALK_NOTIFICATION_DELIVERY_ENABLED`、`DINGTALK_SYNC_DEACTIVATE_MISSING`）联调前保持 `false`。
- **AI 真实大模型**：将 `AI_PROVIDER_MODE` 改为 `live`，填入自己的 `AI_PRIMARY_API_KEY`、`AI_PRIMARY_MODEL`、`AI_PRIMARY_BASE_URL`。
- **招聘邮箱（IMAP）**：将 `MAIL_PROVIDER` 改为 `imap`，填入邮箱授权码与 `MAIL_CREDENTIAL_KEY`。
- **阿里云 OSS**：将 `STORAGE_DRIVER` 改为 `oss`，填入自己的私有 Bucket 与密钥。

---

## 5. 常用质量检查命令

每次补充开发或提交代码前，在仓库根目录运行：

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
| `npm run local:setup` 提示无法执行脚本 | PowerShell 执行策略限制 | 已在 `package.json` 中内置 `-ExecutionPolicy Bypass`，直接通过 `npm run local:setup` 运行即可 |
| API 启动报数据库连接失败 | MySQL 服务未启动，或 `DATABASE_URL` 密码/库名填错 | 在 Windows「服务」里启动 `MySQL80`，核对 `backend/.env` 中账号密码并确认 `talentflow` 库存在 |
| 密码里有 `@`、`#`、`%` 等特殊字符导致连不上库 | URL 中特殊字符未转义 | 使用 `npm run local:setup` 会自动 URL 编码；手动填写时需把 `@` 写成 `%40` |
| Worker 启动报错或解析任务一直排队 | Redis 服务未启动或未运行 `dev:worker` | 运行 `redis-cli ping` 确认返回 `PONG`，确保 Worker 窗口未关闭 |
| 端口被占用（`EADDRINUSE` 3000 或 4173） | 上一次启动的窗口未关闭 | 关闭旧的 PowerShell 运行窗口后重新运行 `npm run local:start` |
| 钉钉登录后跳回登录页 | 混用了 `localhost` 和 `127.0.0.1`，或开放平台回调地址不一致 | 统一访问 `http://localhost:4173`，核对 `DINGTALK_REDIRECT_URI` 与钉钉后台完全一致 |
| 修改数据库结构后代码报字段不存在 | 未重新生成 Prisma Client 或未重启服务 | 关掉运行窗口，执行 `npm run db:generate` 与 `npm run db:migrate`，再重启 |

---

## 7. 当前默认模式与边界提醒

- **业务页面均已连接真实后端数据库**（候选人九阶段、职位/招聘需求、简历入场/校招/邮箱、面试、Offer/背调、入职/试用期、人才库、工作台/报表、管理后台）。
- **外部集成默认处于安全关闭/Mock 状态**：未填写企业真实凭据与显式开启开关前，不会误发真实钉钉消息或日历邀请。
- **浏览器插件**：[extension/](../extension/README.md) 仅包含通用安全骨架，BOSS 直聘与猎聘页面适配器尚待开发。
- 更多管理员操作、待拍板事项与 AI 协作提问模板见 [项目交接与管理员手册](项目交接与管理员手册.md) 与 [上线清单](ats-025-上线清单.md)。
