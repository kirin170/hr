<#
.SYNOPSIS
  TalentFlow ATS 本地开发环境一键启动脚本（自动拉起 Web / API / Worker 三个独立窗口）
#>

$ErrorActionPreference = 'Stop'
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$envFile = Join-Path $RepoRoot 'backend\.env'
$envLocalFile = Join-Path $RepoRoot 'backend\.env.local'

if (-not (Test-Path $envFile) -and -not (Test-Path $envLocalFile)) {
  Write-Host '[错误] 未找到 backend/.env，请先运行初始化命令：npm run local:setup' -ForegroundColor Red
  exit 1
}

$redisReady = $false
if (Get-Command redis-cli -ErrorAction SilentlyContinue) {
  try {
    if ((redis-cli ping 2>$null) -match 'PONG') { $redisReady = $true }
  } catch {}
}
if (-not $redisReady) {
  Write-Host '[提示] 未检测到运行中的 Redis 服务，Worker 队列任务可能暂时无法消费；请先启动本机 Redis 7 服务。' -ForegroundColor Yellow
}

function Start-DevWindow([string]$Title, [string]$NpmScript) {
  $cmd = "`$Host.UI.RawUI.WindowTitle = '$Title'; Set-Location -LiteralPath '$RepoRoot'; npm run $NpmScript"
  Start-Process powershell.exe -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) | Out-Null
}

Write-Host '正在分别启动后端 API、异步 Worker 与前端 Web...' -ForegroundColor Cyan
Start-DevWindow -Title 'TalentFlow API (3000)' -NpmScript 'dev:api'
Start-DevWindow -Title 'TalentFlow Worker' -NpmScript 'dev:worker'
Start-DevWindow -Title 'TalentFlow Web (4173)' -NpmScript 'dev:web'

Write-Host ''
Write-Host '已弹出 3 个运行窗口，等待约 5~10 秒即可访问：' -ForegroundColor Green
Write-Host '  主系统地址：http://localhost:4173  （本地管理员：admin / admin）' -ForegroundColor Green
Write-Host '  校招门户：  http://localhost:4173/campus' -ForegroundColor Green
Write-Host '  停止服务：直接关闭这三个弹出的 PowerShell 窗口即可。' -ForegroundColor Yellow
