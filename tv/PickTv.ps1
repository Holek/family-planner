# Shared by the TV scripts: choose which TV to work on.
# Known TVs live in tvs.txt next to the scripts (stays on this PC), one per line:  Name = IP address
function Get-Tvs($Here) {
  $file = Join-Path $Here 'tvs.txt'
  # No list here yet: use the Snowglass TV list next to this repo, if there is one.
  if (-not (Test-Path $file)) { $file = Join-Path $Here '..\..\Snowglass\tv\tvs.txt' }
  if (-not (Test-Path $file)) { return @() }
  @(Get-Content $file | Where-Object { $_ -match '=' -and $_ -notmatch '^\s*#' } | ForEach-Object {
    $n, $ip = $_ -split '=', 2
    [pscustomobject]@{ Name = $n.Trim(); Ip = ($ip.Trim() -replace ':\d+$', '') }
  })
}
function Pick-Tv($Here, $Default) {
  $tvs = @(Get-Tvs $Here)
  if ($tvs.Count) {
    Write-Host 'Which TV?' -ForegroundColor Cyan
    for ($i = 0; $i -lt $tvs.Count; $i++) { Write-Host ('  {0}. {1}  ({2})' -f ($i + 1), $tvs[$i].Name, $tvs[$i].Ip) }
    Write-Host '  ...or type another IP address (TV: Settings > Network > IP address).'
    $p = 'Number or IP'
  } else {
    $p = 'TV IP address (TV: Settings > Network & Internet > your network > IP address)'
  }
  if ($Default) { $p += " [Enter = $Default]" }
  $t = (Read-Host $p).Trim()
  if (-not $t) { return $Default }
  if ($t -match '^\d{1,2}$' -and [int]$t -ge 1 -and [int]$t -le $tvs.Count) { return $tvs[[int]$t - 1].Ip }
  return ($t -replace ':\d+$', '')
}
