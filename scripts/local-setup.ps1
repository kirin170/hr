<#
.SYNOPSIS
  TalentFlow ATS 本地开发环境一键初始化脚本（Windows 原生，无需 Docker）
.DESCRIPTION
  自动检查 Node.js / MySQL / Redis、安装前后端依赖、基于模板生成本机独立随机密钥、
  引导配置接手人自己的本机 MySQL 连接，并执行数据库迁移与基础角色/本地管理员初始化。
#>

$ErrorActionPreference = 'Stop'
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
Set-Location $RepoRoot

function Write-Step([string]$Text) {
  Write-Host "`n==> $Text" -ForegroundColor Cyan
}

function Write-Ok([string]$Text) {
  Write-Host "  [OK] $Text" -ForegroundColor Green
}

function Write-Warn([string]$Text) {
  Write-Host "  [提示] $Text" -ForegroundColor Yellow
}

function New-RandomSecretBase64([int]$Bytes = 48) {
  $buf = New-Object byte[] $Bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $rng.GetBytes($buf)
  } finally {
    $rng.Dispose()
  }
  return [Convert]::ToBase64String($buf)
}

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  TalentFlow ATS 本地开发环境初始化向导' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan

# 1. 检查 Node.js 与 npm
Write-Step '1/5 检查本机运行时环境'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw '未检测到 Node.js。请先安装 Node.js 22 LTS（https://nodejs.org/），安装后重新打开 PowerShell 再运行本脚本。'
}

$nodeVerRaw = (node --version).Trim()
$nodeMajor = [int]($nodeVerRaw.TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 22) {
  Write-Warn "当前 Node.js 版本为 $nodeVerRaw，推荐使用 Node.js 22 LTS。"
} else {
  Write-Ok "Node.js $nodeVerRaw"
}

$npmVer = (npm --version).Trim()
Write-Ok "npm $npmVer"

$hasMysqlCli = [bool](Get-Command mysql -ErrorAction SilentlyContinue)
if ($hasMysqlCli) {
  Write-Ok '已检测到 mysql 命令行工具'
} else {
  Write-Warn '未在 PATH 中检测到 mysql 命令行（若已用图形工具安装 MySQL 8 并启动服务，请确保已手动创建空库 talentflow）。'
}

$redisReady = $false
if (Get-Command redis-cli -ErrorAction SilentlyContinue) {
  try {
    $pong = (redis-cli ping 2>$null)
    if ($pong -match 'PONG') {
      $redisReady = $true
      Write-Ok 'Redis 服务已运行（PONG）'
    }
  } catch {}
}
if (-not $redisReady) {
  Write-Warn '未检测到运行中的本机 Redis（redis-cli ping 未返回 PONG）。前端与基础 API 可先启动，但异步简历解析、AI 评估与定时任务需要启动 Redis 7 服务。'
}

# 2. 安装前后端依赖
Write-Step '2/5 检查并安装前后端依赖'
if (-not (Test-Path (Join-Path $RepoRoot 'node_modules'))) {
  Write-Host '正在安装前端依赖（npm ci）...'
  npm ci
  if ($LASTEXITCODE -ne 0) { throw '前端依赖安装失败（npm ci）。' }
} else {
  Write-Ok '前端依赖 node_modules 已存在，跳过安装'
}

if (-not (Test-Path (Join-Path $RepoRoot 'backend\node_modules'))) {
  Write-Host '正在安装后端依赖（npm ci --prefix backend）...'
  npm ci --prefix backend
  if ($LASTEXITCODE -ne 0) { throw '后端依赖安装失败（npm ci --prefix backend）。' }
} else {
  Write-Ok '后端依赖 backend/node_modules 已存在，跳过安装'
}

# 3. 初始化 backend/.env（不覆盖已有文件）
Write-Step '3/5 配置 backend/.env（仅使用你本机自己的密码与随机密钥）'
$envExample = Join-Path $RepoRoot 'backend\.env.example'
$envFile = Join-Path $RepoRoot 'backend\.env'
$dbHost = '127.0.0.1'
$dbPort = '3306'
$dbUser = 'root'
$dbPassPlain = ''
$dbName = 'talentflow'
$createdEnv = $false

if (Test-Path $envFile) {
  Write-Ok '检测到已存在 backend/.env，保留你的现有配置不做覆盖。'
} else {
  Write-Host '首次初始化：请填写你本机 MySQL 8 的连接信息（直接回车使用括号内默认值）：'
  $inputHost = Read-Host '  MySQL 主机 [127.0.0.1]'
  if (-not [string]::IsNullOrWhiteSpace($inputHost)) { $dbHost = $inputHost.Trim() }

  $inputPort = Read-Host '  MySQL 端口 [3306]'
  if (-not [string]::IsNullOrWhiteSpace($inputPort)) { $dbPort = $inputPort.Trim() }

  $inputUser = Read-Host '  MySQL 用户名 [root]'
  if (-not [string]::IsNullOrWhiteSpace($inputUser)) { $dbUser = $inputUser.Trim() }

  $securePass = Read-Host '  MySQL 密码（输入时不显示字符，完成后回车）' -AsSecureString
  if ($null -ne $securePass) {
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePass)
    try {
      $dbPassPlain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    } finally {
      [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
  }

  $inputDb = Read-Host '  数据库名称 [talentflow]'
  if (-not [string]::IsNullOrWhiteSpace($inputDb)) { $dbName = $inputDb.Trim() }

  $encodedUser = [System.Uri]::EscapeDataString($dbUser)
  $encodedPass = [System.Uri]::EscapeDataString($dbPassPlain)
  $databaseUrl = "mysql://${encodedUser}:${encodedPass}@${dbHost}:${dbPort}/${dbName}"

  $jwtSecret = New-RandomSecretBase64 48
  $refreshPepper = New-RandomSecretBase64 48

  $content = Get-Content -LiteralPath $envExample -Raw -Encoding UTF8
  $content = [regex]::Replace($content, '(?m)^DATABASE_URL=.*$', "DATABASE_URL=$databaseUrl")
  $content = [regex]::Replace($content, '(?m)^JWT_ACCESS_SECRET=.*$', "JWT_ACCESS_SECRET=$jwtSecret")
  $content = [regex]::Replace($content, '(?m)^REFRESH_TOKEN_PEPPER=.*$', "REFRESH_TOKEN_PEPPER=$refreshPepper")

  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($envFile, $content, $utf8NoBom)
  $createdEnv = $true
  Write-Ok '已生成 backend/.env，并为你自动生成了全新的本机随机 JWT 密钥（钉钉/AI/邮箱默认安全关闭，无需填写即可启动）。'
}

# 4. 尝试自动创建空库（仅当首次生成 .env 且本机有 mysql CLI 时）
Write-Step '4/5 检查并准备 MySQL 数据库'
if ($createdEnv -and $hasMysqlCli) {
  $safeDbName = $dbName -replace '[^a-zA-Z0-9_]', ''
  if ($safeDbName -eq $dbName -and $safeDbName.Length -gt 0) {
    $prevMysqlPwd = $env:MYSQL_PWD
    try {
      $env:MYSQL_PWD = $dbPassPlain
      $sql = "CREATE DATABASE IF NOT EXISTS ``$safeDbName`` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
      & mysql -h $dbHost -P $dbPort -u $dbUser -e $sql 2>$null
      if ($LASTEXITCODE -eq 0) {
        Write-Ok "已确认数据库 $safeDbName 就绪"
      } else {
        Write-Warn "自动建库未成功，请确认本机 MySQL 8 服务已启动且账号密码正确，或手动创建空库 $safeDbName。"
      }
    } finally {
      $env:MYSQL_PWD = $prevMysqlPwd
    }
  }
} else {
  Write-Warn '请确认 backend/.env 中 DATABASE_URL 对应的 MySQL 数据库已创建且服务正在运行。'
}

# 5. 执行 Prisma 生成、迁移与种子数据
Write-Step '5/5 初始化数据库表结构与默认管理员（npm run db:setup）'
npm run db:setup
if ($LASTEXITCODE -ne 0) {
  throw '数据库初始化失败。请检查 MySQL 8 服务是否已启动、数据库是否已创建以及 backend/.env 中的 DATABASE_URL 是否正确。'
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  初始化完成！' -ForegroundColor Green
Write-Host '  下一步请运行：npm run local:start' -ForegroundColor Green
Write-Host '  浏览器打开：http://localhost:4173' -ForegroundColor Green
Write-Host '  本地开发默认管理员：账号 admin / 密码 admin' -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
