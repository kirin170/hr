# TalentFlow ATS 协作与 AI 辅助开发规范

本文件同时服务于仓库维护者与 AI 编程助手（如 Claude Code、Cursor、Antigravity 等）。开始任何修改前请完整遵守以下约束。

---

## 1. Git 分支与发布规则

- `master` 是受保护的发布分支，**禁止直接向 `master` 提交或推送**。
- 所有日常开发与补充修改一律在 `dev` 分支进行：开工前先执行 `git switch dev` 并拉取最新 `origin/dev`。
- 禁止对共享的 `dev` 或 `master` 分支执行 `force-push` 或重写提交历史。
- 需要发布到 `master` 时，在 GitHub 上发起 `dev -> master` 的 Pull Request，等待 GitHub Actions 质量门禁与密钥扫描全部通过、并经仓库管理员确认后再合并。
- **网络代理提示**：若本机直连 GitHub 出现连接重置，请在各自本机为当前仓库单独配置代理，不要把个人代理地址或本机绝对路径写死到仓库文档和代码里。

---

## 2. 不可突破的业务与合规红线

在执行任何功能补充或界面改动时，**禁止破坏以下已定稿的业务边界**（权威依据见 `docs/ats-功能需求文档-v1.2.md` 与 `docs/ats-PRD-v1.0.md`）：

1. **禁止存储薪资明细**：系统仅记录谈薪结果或“薪资已返回”等状态，**不得新增字段保存具体薪资数值、定薪明细或薪酬方案**；Offer 录用审批材料仅允许包含简历信息、面试登记表、录用职级三项，严禁夹带薪资或面试评价。
2. **禁止自建审批流**：审批能力统一对接钉钉 OA，不自建审批引擎，也不反向修改钉钉 OA 原单。
3. **AI 结果严禁自动转正式**：简历解析、简历评估、面试评估结果均须经人工复核确认，高置信度也不自动转正式、不自动推进候选人阶段、不替代审批结论。
4. **面试评价不自动推进阶段**：提交或修改面试评价不得触发候选人主阶段变更；阶段流转必须通过显式业务动作完成并写入时间线与审计日志。
5. **敏感信息必须走独立授权与私有存储**：候选人联系方式、背调材料、银行流水等必须通过独立字段/材料授权校验；附件严禁暴露静态公开目录，必须通过后端短期签名链接读取并记录审计。
6. **试用期范围边界**：试用期模块只记录是否转正及转正日期，不建设绩效评分、考勤打卡或目标考核功能。
7. **禁止恢复演示假数据**：前端业务页面必须读写后端真实 API，禁止往 `src/data.ts` 新增演示数据或将业务数据写回 `localStorage`。

---

## 3. 工程、数据库与安全护栏

1. **严禁篡改历史数据库迁移**：`backend/prisma/migrations/` 下已提交的迁移目录不可编辑或删除。调整 `backend/prisma/schema.prisma` 时，必须通过 `npm run db:migrate` 生成新的增量迁移文件；在已有业务库上执行迁移前必须先备份数据库。
2. **严禁提交任何真实密钥或凭据**：数据库密码、钉钉 AppSecret/回调密钥、OSS Key、邮箱授权码、AI API Key、证书文件只能放在未跟踪的 `backend/.env` 中，禁止写入代码、文档或测试夹具（CI 已启用 Gitleaks 扫描）。
3. **禁止在未确认时开启高危外发开关**：`DINGTALK_CALENDAR_WRITE_ENABLED`、`DINGTALK_NOTIFICATION_DELIVERY_ENABLED`、`DINGTALK_SYNC_DEACTIVATE_MISSING` 在非生产联调阶段必须保持 `false`，避免向真实员工误发消息或误停用账号。
4. **保持环境模板与文档同步**：
   - 新增或修改后端环境变量时，必须同步更新 `backend/.env.example`（只写占位或留空，不填真实值）。
   - 新增或修改后端接口路由、权限点或错误码时，必须同步更新 `docs/ats-API契约与错误码参考-v1.0.md`。
5. **后端 ESM 规范**：`backend/` 为 ESM 工程（`"type": "module"`），相对路径导入需使用 `.js` 后缀，单元测试使用 Vitest（`vi.fn()`）。

---

## 4. 每次修改后的必跑验收命令

每次完成功能补充或 bug 修复后，须在仓库根目录依次执行以下检查并向用户汇报真实结果（不得跳跑或口头推定通过）：

```powershell
npm run db:validate
npm run typecheck --prefix backend
npm run lint --prefix backend
npm test --prefix backend
npm run build:api
npm run build
```

若改动涉及浏览器扩展，额外执行：

```powershell
npm run test:extension
```

若改动涉及后端 API 接口或数据库迁移，额外执行（仅在隔离测试库，切勿污染已有业务库）：

```powershell
npm run test:e2e --prefix backend
```
