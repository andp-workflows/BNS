# Runs the demo commands on a laptop where node is not on PATH.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 start     (or reset, stop)
param([Parameter(Mandatory = $true)][ValidateSet('reset', 'start', 'stop')][string]$Command, [switch]$Build)
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  $pkg = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1
  if (-not $pkg) { Write-Error 'node was not found. Install Node 24, or open a terminal where node works.'; exit 1 }
  $env:Path = "$($pkg.InstallLocation)\dependencies\node\bin;$($pkg.InstallLocation)\dependencies\bin\fallback;" + $env:Path
}
Set-Location (Join-Path $PSScriptRoot '..\..')
$more = @(); if ($Build) { $more += '--build' }
node scripts/demo/cli.mjs $Command @more
exit $LASTEXITCODE
