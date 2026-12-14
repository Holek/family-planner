param([switch]$NoAsk)
# Installs the Family Planner TV app (FamilyPlannerTV.apk in this folder) on the TV over network ADB and opens it.
# Optionally lets it open by itself when the TV starts.
# Run Planner-TV.cmd once first (it downloads adb and pairs with the TV).
$ErrorActionPreference = 'Continue'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Adb  = Join-Path $Here 'platform-tools\adb.exe'
$Apk  = Join-Path $Here 'FamilyPlannerTV.apk'
$Pkg  = 'io.github.outlandishdal.familyplanner'
function Say($m, $c = 'Gray') { Write-Host $m -ForegroundColor $c }
function A { & $Adb @args 2>&1 | ForEach-Object { "$_" } | Out-String }
function Fail($m) { Say ''; Say "PROBLEM: $m" Red; Say ''; exit 1 }
try { Start-Transcript (Join-Path $Here 'last-app-install-log.txt') -Force | Out-Null } catch {}

if (-not (Test-Path $Adb)) { Fail 'adb not found. Run Planner-TV.cmd once first.' }
# Get the newest built app from GitHub (falls back to the copy in this folder).
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$tmp = "$Apk.new"
try {
  Invoke-WebRequest "https://raw.githubusercontent.com/OutlandishDal/family-planner/main/tv/FamilyPlannerTV.apk?t=$([DateTime]::UtcNow.Ticks)" -OutFile $tmp -UseBasicParsing -ErrorAction Stop
  Move-Item $tmp $Apk -Force; Say 'Downloaded the latest FamilyPlannerTV.apk.'
} catch { Remove-Item $tmp -ErrorAction SilentlyContinue }
if (-not (Test-Path $Apk)) { Fail 'FamilyPlannerTV.apk is missing and could not be downloaded.' }
$IpFile = Join-Path $Here 'tv-ip.txt'
$Ip = if (Test-Path $IpFile) { (Get-Content $IpFile -Raw).Trim() } else { '' }
. (Join-Path $Here 'PickTv.ps1')
if (-not $NoAsk) { $Ip = Pick-Tv $Here $Ip }
if ($Ip) { Set-Content $IpFile $Ip }
if (-not $Ip) { Fail 'No TV IP address.' }
$S = "${Ip}:5555"

Say "Connecting to $Ip ..." Cyan
A start-server | Out-Null
Say (A connect $S).Trim()
for ($i = 0; $i -lt 20 -and ((A devices) -notmatch [regex]::Escape($S) + '\s+device\b'); $i++) { Start-Sleep 1 }
if ((A devices) -notmatch [regex]::Escape($S) + '\s+device\b') { Fail "Couldn't connect to the TV. Is it on, and is network debugging still on?" }

function AppVer { $d = (A -s $S shell dumpsys package $Pkg) -join "`n"; $n = [regex]::Match($d, 'versionName=(\S+)').Groups[1].Value; $c = [regex]::Match($d, 'versionCode=(\d+)').Groups[1].Value; if ($n) { "$n (build $c)" } else { '' } }
$OldVer = AppVer
if ($OldVer) { Say "Version on the TV now: $OldVer" } else { Say 'Family Planner is not on this TV yet.' }
Say 'Installing the Family Planner app...' Cyan
$r = A -s $S install -r $Apk
Say $r.Trim()
if ($r -notmatch 'Success') { Fail 'Install did not report Success (see above).' }
$NewVer = AppVer
if ($OldVer -and $OldVer -eq $NewVer) { Say "Version: $NewVer (already the newest)" Green } elseif ($OldVer) { Say "Updated: $OldVer  ->  $NewVer" Green } else { Say "Installed version: $NewVer" Green }

$boot = (Read-Host 'Open Family Planner by itself when the TV starts? (y/N)').Trim()
$bootOn = $boot -match '^(y|yes)$'
if ($bootOn) {
  A -s $S shell appops set $Pkg SYSTEM_ALERT_WINDOW allow | Out-Null   # lets it come to the front after the TV starts
  A -s $S shell dumpsys deviceidle whitelist "+$Pkg" | Out-Null
}

# The Google script link (exec URL + ?k=KEY), kept on this PC only, so nobody has to type it on the TV.
$LinkFile = Join-Path $Here 'planner-link.txt'
$extra = @()
if (Test-Path $LinkFile) {
  $link = (Get-Content $LinkFile -Raw).Trim()
  if ($link -match '^https://script\.google\.com/\S+$') { $extra = @('--es', 'link', "'$link'"); Say 'Connecting the planner to your Google script too.' Cyan }
}
Say 'Opening Family Planner...' Cyan
A -s $S shell input keyevent KEYCODE_WAKEUP | Out-Null
Say (A -s $S shell am start -n "$Pkg/.MainActivity" --ez boot $(if ($bootOn) { 'true' } else { 'false' }) @extra).Trim()
Say ''
Say 'Done. Family Planner is in the TV''s apps row; pin it to the favourites for one-press access.' Green
Say 'On the TV: arrows move, OK ticks, Back closes a window, Back on the Today tab goes to the TV home screen.' Yellow
Say 'First time: open the gear tab and choose Connect Google script (see README, Option B).' Yellow
Say ''
Read-Host 'Press Enter to close'
