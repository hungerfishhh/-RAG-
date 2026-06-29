$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$frontendRoot = Join-Path $projectRoot "frontend"
Set-Location $frontendRoot

Write-Host "Starting frontend dev server..." -ForegroundColor Cyan
Write-Host "Project: $frontendRoot"
Write-Host "URL:     http://127.0.0.1:5173"
Write-Host "Stop:    press Ctrl+C in this terminal"
Write-Host ""
npm run dev