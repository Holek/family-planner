# Family Planner on an Android / Google TV, from a Windows PC, over network ADB.
# - Downloads Google's Android platform-tools (adb) into this folder if missing (no admin rights).
# - Connects to the TV (plain network debugging on :5555, or Android 11+ wireless-debugging pairing).
# - Opens the Family Planner TV app, installing it first (Install-Planner-App.ps1) if it isn't on the TV.
# Usage: run Planner-TV.cmd (setup) or Open-Planner-on-TV.cmd (just reopen, -OpenOnly).

param(
  [string]$TvIp = '',
  [string]$Url = 'https://outlandishdal.github.io/family-planner/',
  [switch]$OpenOnly
)

# 'Continue', not 'Stop': in Windows PowerShell 5.1, adb's normal messages on stderr
# (e.g. "daemon not running; starting now") would otherwise end the script.
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$Tools   = Join-Path $Here 'platform-tools'
$Adb     = Join-Path $Tools 'adb.exe'
$IpFile  = Join-Path $Here 'tv-ip.txt'
$Pkg     = 'io.github.outlandishdal.familyplanner'   # the Family Planner TV app
try { Start-Transcript (Join-Path $Here 'last-run-log.txt') -Force | Out-Null } catch {}

function Say($msg, $color = 'Gray') { Write-Host $msg -ForegroundColor $color }
function Fail($msg) { Say ''; Say "PROBLEM: $msg" Red; Say ''; exit 1 }
function AdbRun { & $Adb @args 2>&1 | ForEach-Object { "$_" } | Out-String }

# ---------- 1. adb ----------
# Reuse the adb that Snowglass already downloaded next to this repo, if there is one.
$SgTools = Join-Path $Here '..\..\Snowglass\tv\platform-tools'
if (-not (Test-Path $Adb) -and (Test-Path (Join-Path $SgTools 'adb.exe'))) {
  Say 'Copying adb from the Snowglass folder...' Cyan
  Copy-Item $SgTools $Tools -Recurse -Force
}
if (-not (Test-Path $Adb)) {
  Say 'Downloading Android platform-tools (adb) from Google...' Cyan
  $zip = Join-Path $env:TEMP 'platform-tools-windows.zip'
  try {
    Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile $zip -UseBasicParsing -ErrorAction Stop
  } catch { Fail "Couldn't download adb: $($_.Exception.Message)" }
  Expand-Archive $zip -DestinationPath $Here -Force -ErrorAction Stop
  Remove-Item $zip -ErrorAction SilentlyContinue
  if (-not (Test-Path $Adb)) { Fail 'adb.exe was not found after unzipping.' }
}
& $Adb start-server 2>&1 | Out-Null

# ---------- 2. connect ----------
if (-not $TvIp -and (Test-Path $IpFile)) { $TvIp = (Get-Content $IpFile -Raw).Trim() }
. (Join-Path $Here 'PickTv.ps1')
# Ask which TV, unless just reopening the only TV this PC knows.
if (-not $TvIp -or -not $OpenOnly -or @(Get-Tvs $Here).Count -gt 1) { $TvIp = Pick-Tv $Here $TvIp }
if (-not $TvIp) { Fail 'No TV IP address given.' }
$TvIp = $TvIp -replace ':\d+$', ''
Set-Content $IpFile $TvIp

function Connected { (AdbRun devices) -match [regex]::Escape($TvIp) + ':\d+\s+device\b' }
function Serial { $m = [regex]::Match((AdbRun devices), [regex]::Escape($TvIp) + ':\d+(?=\s+device\b)'); $m.Value }

Say "Connecting to $TvIp ..." Cyan
if (-not (Connected)) {
  $out = AdbRun connect "${TvIp}:5555"
  Say $out.Trim()
  $told = $false
  for ($i = 0; $i -lt 40 -and -not (Connected); $i++) {
    if (-not $told -and ((AdbRun devices) -match 'unauthorized')) {
      Say '>>> Look at the TV: tick "Always allow from this computer", then OK.' Yellow; $told = $true
    }
    Start-Sleep 1
    if ($i % 5 -eq 4) { AdbRun connect "${TvIp}:5555" | Out-Null }
  }
}
if (-not (Connected)) {
  Say ''
  Say 'Plain network debugging did not answer. Trying Wireless debugging (pairing code) instead.' Yellow
  Say 'On the TV: Settings > System > Developer options > Wireless debugging > Pair device with pairing code.'
  $pairAddr = (Read-Host 'Type the IP:port shown under the pairing code (e.g. 192.168.1.50:37123)').Trim()
  $code     = (Read-Host 'Type the 6-digit pairing code').Trim()
  Say (AdbRun pair $pairAddr $code).Trim()
  $port = (Read-Host 'Now type the port from the main Wireless debugging screen ("IP address & Port", the number after the colon)').Trim()
  Say (AdbRun connect "${TvIp}:$port").Trim()
  for ($i = 0; $i -lt 15 -and -not (Connected); $i++) { Start-Sleep 1 }
}
if (-not (Connected)) {
  Fail "Couldn't connect to the TV. Check: PC and TV on the same network, Developer options > USB debugging (and Network/Wireless debugging) ON, and accept the prompt on the TV."
}
$S = Serial
Say "Connected ($S)." Green

# ---------- 3. Family Planner app ----------
$has = (AdbRun -s $S shell pm list packages $Pkg) -match ('package:' + [regex]::Escape($Pkg) + '(\s|$)')
if (-not $has -or -not $OpenOnly) {
  Say 'Installing the Family Planner TV app...' Cyan
  & (Join-Path $Here 'Install-Planner-App.ps1') -NoAsk
  exit $LASTEXITCODE
}

# ---------- 4. open Family Planner ----------
Say 'Opening Family Planner on the TV...' Cyan
& $Adb -s $S shell input keyevent KEYCODE_WAKEUP 2>&1 | Out-Null
$out = AdbRun -s $S shell am start -n "$Pkg/.MainActivity"
Say $out.Trim()
if ($out -match 'Error') { Fail "Couldn't open Family Planner (see above). Try Install-Planner-App.cmd." }
Say 'Done.' Green
