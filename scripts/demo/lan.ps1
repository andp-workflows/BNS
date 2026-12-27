# Shows the demo on a phone in the same Wi-Fi (TASK-29).
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\lan.ps1          prints the addresses
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\lan.ps1 -Start   restarts the demo so a phone can use it (about 2 minutes)
# It never changes the Windows Firewall: it prints the one line for you to run, and the line that removes it again.
param([switch]$Start)
$route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object { $_.RouteMetric + (Get-NetIPInterface -InterfaceIndex $_.InterfaceIndex -AddressFamily IPv4).InterfaceMetric } | Select-Object -First 1
$ip = if ($route) { (Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 | Select-Object -First 1).IPAddress }
if (-not $ip) { Write-Output 'This laptop is not on a network. Connect it to the same Wi-Fi as the phone, then run this again.'; exit 1 }
$api = if ($env:DEMO_API_PORT) { $env:DEMO_API_PORT } else { 4000 }
$web = if ($env:DEMO_WEB_PORT) { $env:DEMO_WEB_PORT } else { 5000 }
$shop = if ($env:DEMO_SHOP_PORT) { $env:DEMO_SHOP_PORT } else { 5100 }
if ($Start) {
  $env:DEMO_HOST = $ip
  & "$PSScriptRoot\demo.ps1" stop
  & "$PSScriptRoot\demo.ps1" start -Build
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
Write-Output ''
Write-Output "Laptop address:   $ip"
Write-Output "Website:          http://${ip}:$shop"
Write-Output "Staff system:     http://${ip}:$web    (logins: docs/DEMO.md)"
Write-Output ''
if (-not $Start) { Write-Output 'If the demo was started the normal way, the staff system only works on this laptop. Run this script with -Start first.'; Write-Output '' }
Write-Output 'If the phone cannot open them, Windows Firewall is blocking it. Open PowerShell AS ADMINISTRATOR and run:'
Write-Output "  New-NetFirewallRule -DisplayName 'Bhini demo' -Direction Inbound -Protocol TCP -LocalPort $api,$web,$shop -RemoteAddress LocalSubnet -Action Allow"
Write-Output 'After the test, remove it again (also as administrator):'
Write-Output "  Remove-NetFirewallRule -DisplayName 'Bhini demo'"
Write-Output 'Then start the demo the normal way:'
Write-Output '  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 stop'
Write-Output '  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 start -Build'
