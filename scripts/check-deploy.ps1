# LEAP deploy checker. Run from D:\LEAP-MARKETPLACE after "git push" and the deploy command:
#   powershell -ExecutionPolicy Bypass -File scripts\check-deploy.ps1
# It compares your last commit with the server's, waits while deploy.sh is still running (up to 10 minutes), then shows
# the end of deploy.log and any error lines. Read-only on the server: it changes nothing there.
param([int]$WaitMinutes = 10)

$Key    = "D:\leap-keys\id_ed25519"
$Server = "leap@5.222.12.160"
$App    = "/srv/leap/app"
$Log    = "/srv/leap/deploy.log"

function Remote($cmd) { (ssh -i $Key -o ConnectTimeout=15 $Server $cmd) 2>&1 }

$local = (git log -1 --abbrev=12 --format="%h %s").Trim()
$localHash = $local.Split(" ")[0]
Write-Host ""
Write-Host "Your last commit : $local" -ForegroundColor Cyan
$ahead = (git status -sb | Select-Object -First 1)
if ($ahead -match "ahead") { Write-Host "WARNING: not pushed yet ($ahead). Run git push first." -ForegroundColor Yellow }

$deadline = (Get-Date).AddMinutes($WaitMinutes)
while ($true) {
  $running = Remote "pgrep -f '[d]eploy/deploy.sh' >/dev/null && echo yes || echo no"
  $serverLine = (Remote "cd $App && git log -1 --abbrev=12 --format='%h %s'") | Select-Object -Last 1
  $serverHash = "$serverLine".Split(" ")[0]
  if ("$running".Trim() -eq "no") { break }
  if ((Get-Date) -gt $deadline) { Write-Host "Deploy still running after $WaitMinutes minutes." -ForegroundColor Yellow; break }
  Write-Host ("{0}  deploy running... server is on {1}" -f (Get-Date -Format "HH:mm:ss"), $serverHash)
  Start-Sleep -Seconds 15
}

Write-Host "Server commit    : $serverLine" -ForegroundColor Cyan
Write-Host ""
Write-Host "---- last 20 lines of deploy.log ----" -ForegroundColor DarkGray
Remote "tail -20 $Log"
Write-Host "-------------------------------------" -ForegroundColor DarkGray

$errors = Remote "grep -inE 'error|failed|fatal|ERR!' $Log | grep -viE 'no error|0 error|errors: 0' | tail -8"
$migr   = Remote "grep -ioE 'migration[^ ]* *[0-9]{3}[^ ]*|[0-9]{3}_[a-z_]+\.sql' $Log | tail -3"

Write-Host ""
if ($migr) { Write-Host "Migrations in this deploy:" -ForegroundColor Cyan; $migr | ForEach-Object { Write-Host "  $_" } }
if ($errors) {
  Write-Host "Lines that mention an error (check them):" -ForegroundColor Yellow
  $errors | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
}

Write-Host ""
if ($serverHash -ne $localHash) {
  Write-Host "NOT DEPLOYED: the server is on $serverHash, you are on $localHash." -ForegroundColor Red
  Write-Host "Check that git push worked, then run the deploy command again." -ForegroundColor Red
} elseif ($errors) {
  Write-Host "DEPLOYED $localHash, but the log mentions errors: read the yellow lines above." -ForegroundColor Yellow
} else {
  Write-Host "DEPLOYED OK: the server runs $localHash. Now press Ctrl+F5 in the browser." -ForegroundColor Green
}
Write-Host "Before pasting any output in chat, check it for long random strings (keys, passwords)." -ForegroundColor DarkGray
