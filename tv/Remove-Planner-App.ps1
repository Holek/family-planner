# Removes the Family Planner TV app from the TV.
$ErrorActionPreference = 'Continue'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Adb  = Join-Path $Here 'platform-tools\adb.exe'
$IpFile = Join-Path $Here 'tv-ip.txt'
$Ip = if (Test-Path $IpFile) { (Get-Content $IpFile -Raw).Trim() } else { '' }
. (Join-Path $Here 'PickTv.ps1'); $Ip = Pick-Tv $Here $Ip
if (-not $Ip) { Write-Host 'No TV IP address.'; exit 1 }
Set-Content $IpFile $Ip
& $Adb connect "${Ip}:5555" 2>&1 | ForEach-Object { "$_" }
& $Adb -s "${Ip}:5555" uninstall io.github.outlandishdal.familyplanner 2>&1 | ForEach-Object { "$_" }
Read-Host 'Press Enter to close'
