$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

$python = Join-Path $projectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
  $python = "python"
}

Write-Host "Starting backend API..." -ForegroundColor Cyan
Write-Host "Project: $projectRoot"
Write-Host "URL:     http://127.0.0.1:8000"
Write-Host "Docs:    http://127.0.0.1:8000/docs"
Write-Host "Stop:    press Ctrl+C in this terminal"
Write-Host ""
& $python "backend\app\run.py"