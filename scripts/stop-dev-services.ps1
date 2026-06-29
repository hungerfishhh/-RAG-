$ErrorActionPreference = "SilentlyContinue"
$ports = @(8000, 5173)
$stoppedAny = $false

function Stop-DevProcessById([int]$pidValue) {
  $proc = Get-Process -Id $pidValue
  if ($proc) {
    Write-Host ("Stopping PID {0} ({1})" -f $proc.Id, $proc.ProcessName) -ForegroundColor Cyan
    Stop-Process -Id $proc.Id -Force
    return $true
  }

  Write-Host ("PID {0} is not visible in the process table. Checking for child processes..." -f $pidValue) -ForegroundColor Yellow
  $children = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "parent_pid=$pidValue" }
  foreach ($child in $children) {
    Write-Host ("Stopping child PID {0} ({1})" -f $child.ProcessId, $child.Name) -ForegroundColor Cyan
    Stop-Process -Id $child.ProcessId -Force
  }
  return (($children | Measure-Object).Count -gt 0)
}

$connections = foreach ($port in $ports) {
  Get-NetTCPConnection -LocalPort $port -State Listen
}
$pids = $connections | Select-Object -ExpandProperty OwningProcess -Unique

foreach ($pidValue in $pids) {
  if (Stop-DevProcessById ([int]$pidValue)) { $stoppedAny = $true }
}

# Uvicorn/reloader on Windows can leave a multiprocessing child after the parent is gone.
$projectChildren = Get-CimInstance Win32_Process | Where-Object {
  $_.Name -eq "python.exe" -and ($_.CommandLine -match "multiprocessing.spawn" -or $_.CommandLine -match "backend\\app\\run.py" -or $_.CommandLine -match "backend/app/run.py")
}
foreach ($child in $projectChildren) {
  Write-Host ("Stopping Python dev child PID {0}" -f $child.ProcessId) -ForegroundColor Cyan
  Stop-Process -Id $child.ProcessId -Force
  $stoppedAny = $true
}

if (-not $stoppedAny) {
  Write-Host "No backend/frontend dev services were found on ports 8000 or 5173." -ForegroundColor Yellow
}

Start-Sleep -Milliseconds 800
foreach ($port in $ports) {
  $test = Test-NetConnection 127.0.0.1 -Port $port -WarningAction SilentlyContinue
  if ($test.TcpTestSucceeded) {
    Write-Host ("Port {0} is still reachable." -f $port) -ForegroundColor Yellow
  } else {
    Write-Host ("Port {0} is closed." -f $port) -ForegroundColor Green
  }
}