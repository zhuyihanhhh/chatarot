param([int]$timeoutSec=1500)
# Use a dedicated maintenance process. The title includes already current cards.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$port = if ($env:PORT) { [int]$env:PORT } else { 3090 }
$udd = Join-Path ([IO.Path]::GetTempPath()) ("chatarot-bake-" + [guid]::NewGuid())
$previousPort = $env:PORT
$browser = $null
$srv = $null
try {
  $env:PORT = $port
  $srv = Start-Process -FilePath node -ArgumentList "server.js", "--bake" -WorkingDirectory $root -PassThru -WindowStyle Hidden
  Start-Sleep -Seconds 2
  if ($srv.HasExited) { throw "Cannot start maintenance server on port $port. Close the existing server or set PORT." }
  $browser = Start-Process -FilePath $edge -ArgumentList @("--headless=new", "--user-data-dir=`"$udd`"", "--remote-debugging-port=0", "http://127.0.0.1:$port/tools/bake.html?auto") -PassThru -WindowStyle Hidden
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  $portFile = Join-Path $udd "DevToolsActivePort"
  $done = $false
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    if ($srv.HasExited -or $browser.HasExited) { throw "Bake process exited early" }
    if (!(Test-Path -LiteralPath $portFile)) { continue }
    $cdp = [int](Get-Content -LiteralPath $portFile -TotalCount 1)
    $pages = Invoke-RestMethod -Uri "http://127.0.0.1:$cdp/json/list" -TimeoutSec 5
    if ($pages.title -contains "BAKE FAIL") { throw "One or more cards failed to bake" }
    if ($pages.title -contains "BAKE DONE") { $done = $true; break }
  }
  if (!$done) { throw "Bake timed out" }
  "All 78 cards are current"
} finally {
  $env:PORT = $previousPort
  foreach ($process in @($browser, $srv)) {
    if ($process -and !$process.HasExited) { $process.Kill(); [void]$process.WaitForExit(5000) }
  }
  if (Test-Path -LiteralPath $udd) {
    $target = (Resolve-Path -LiteralPath $udd).ProviderPath
    if ($target -eq [IO.Path]::GetFullPath($udd) -and (Split-Path $target -Leaf) -like "chatarot-bake-*") {
      Remove-Item -LiteralPath $target -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}
