# TASK-22: wake the staging API before a demo (Render free sleeps after 15 minutes idle; waking takes about a minute).
# Usage: powershell -File scripts/staging/wake.ps1 -Api https://<api>.onrender.com
param([string]$Api = $env:STAGING_API_URL)
if (-not $Api) { Write-Host "Pass -Api https://<api>.onrender.com (or set STAGING_API_URL)"; exit 2 }
$Api = $Api.TrimEnd('/')
$start = Get-Date
for ($i = 1; $i -le 12; $i++) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing "$Api/health" -TimeoutSec 70
    if ($r.StatusCode -eq 200) { Write-Host ("Staging API is awake ({0:n0} s)." -f ((Get-Date) - $start).TotalSeconds); exit 0 }
  } catch { Write-Host "Still waking ($i)..." }
  Start-Sleep -Seconds 10
}
Write-Host "The staging API did not wake in time. Check the service in the Render dashboard."
exit 1
