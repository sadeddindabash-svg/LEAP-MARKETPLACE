# patch-security-baseline: checks every part of LEAP for libraries with known security problems, and which are out of date.
# Run from D:\LEAP-MARKETPLACE:   powershell -ExecutionPolicy Bypass -File .\scripts\security-audit.ps1
# Changes NOTHING (no install, no update). Writes the report to Downloads\leap-audit.txt: send that file to Claude, who then prepares
# safe updates (security fixes first, inside the same major version, so the websites and the app keep working; tests run after each).
$ErrorActionPreference = 'Continue'
$root = Get-Location
$out = Join-Path $env:USERPROFILE 'Downloads\leap-audit.txt'
"LEAP security audit  $(Get-Date -Format 'yyyy-MM-dd HH:mm')" | Out-File $out -Encoding utf8
$projects = @('services\api', 'apps\web-storefront', 'apps\admin-dashboard', 'apps\supplier-portal', 'apps\hub-portal')
foreach ($p in $projects) {
  $dir = Join-Path $root $p
  if (-not (Test-Path (Join-Path $dir 'package.json'))) { "`n=== $p : no package.json, skipped" | Out-File $out -Append -Encoding utf8; continue }
  Write-Host "Checking $p ..."
  Push-Location $dir
  "`n=== $p : npm audit (what the live site uses) ===" | Out-File $out -Append -Encoding utf8
  (npm audit --omit=dev 2>&1 | Out-String) | Out-File $out -Append -Encoding utf8
  "`n=== $p : npm audit (with the build tools) ===" | Out-File $out -Append -Encoding utf8
  (npm audit 2>&1 | Select-Object -Last 15 | Out-String) | Out-File $out -Append -Encoding utf8
  "`n=== $p : npm outdated ===" | Out-File $out -Append -Encoding utf8
  (npm outdated 2>&1 | Out-String) | Out-File $out -Append -Encoding utf8
  Pop-Location
}
$mobile = Join-Path $root 'apps\mobile'
if (Test-Path (Join-Path $mobile 'pubspec.yaml')) {
  Write-Host 'Checking apps\mobile ...'
  Push-Location $mobile
  "`n=== apps\mobile : flutter pub outdated ===" | Out-File $out -Append -Encoding utf8
  (flutter pub outdated 2>&1 | Out-String) | Out-File $out -Append -Encoding utf8
  Pop-Location
}
"`n=== secrets check ===" | Out-File $out -Append -Encoding utf8
(node (Join-Path $root 'scripts\check-secrets.js') 2>&1 | Out-String) | Out-File $out -Append -Encoding utf8
Write-Host "`nDone. Send this file to Claude: $out"
