# Saves what the TV is showing (tv-screen.png) and its recent log (tv-log.txt) into this folder.
$ErrorActionPreference = 'Continue'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Adb  = Join-Path $Here 'platform-tools\adb.exe'
$IpFile = Join-Path $Here 'tv-ip.txt'
$Ip = if (Test-Path $IpFile) { (Get-Content $IpFile -Raw).Trim() } else { '' }
. (Join-Path $Here 'PickTv.ps1'); $Ip = Pick-Tv $Here $Ip
if (-not $Ip) { Write-Host 'No TV IP address.'; exit 1 }
Set-Content $IpFile $Ip
function A { & $Adb @args 2>&1 | ForEach-Object { "$_" } | Out-String }
Write-Host "Connecting to $Ip ..."
A connect "${Ip}:5555" | Write-Host
$S = "${Ip}:5555"
$out = Join-Path $Here 'tv-log.txt'
"=== packages ===" | Set-Content $out
A -s $S shell pm list packages | Select-String 'familyplanner|webview' | Out-String | Add-Content $out
"=== focus ===" | Add-Content $out
A -s $S shell dumpsys window | Select-String 'mCurrentFocus|mFocusedApp' | Out-String | Add-Content $out
"=== resolve ===" | Add-Content $out
A -s $S shell cmd package resolve-activity --brief -c android.intent.category.LEANBACK_LAUNCHER io.github.outlandishdal.familyplanner | Add-Content $out
"=== build ===" | Add-Content $out
A -s $S shell getprop ro.build.version.release | Add-Content $out
A -s $S shell getprop ro.product.model | Add-Content $out
A -s $S shell dumpsys package com.google.android.webview | Select-String 'versionName' | Out-String | Add-Content $out
"=== cpu (top) ===" | Add-Content $out
A -s $S shell top -b -n 1 -m 15 | Add-Content $out
"=== planner app memory ===" | Add-Content $out
A -s $S shell dumpsys meminfo io.github.outlandishdal.familyplanner | Select-Object -First 1 | Add-Content $out
A -s $S shell dumpsys meminfo | Add-Content $out
"=== logcat ===" | Add-Content $out
A -s $S logcat -d -t 1500 | Add-Content $out
A -s $S shell screencap -p /sdcard/fp-screen.png | Out-Null
A -s $S pull /sdcard/fp-screen.png (Join-Path $Here 'tv-screen.png') | Write-Host
Write-Host "Saved tv-log.txt and tv-screen.png. You can close this window." -ForegroundColor Green
Start-Sleep 5
