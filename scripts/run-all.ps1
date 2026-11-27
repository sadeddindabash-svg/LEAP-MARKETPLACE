# LEAP: start everything for local work, each in its own window (close a window to stop that one).
#   powershell -ExecutionPolicy Bypass -File scripts\run-all.ps1           -> API + storefront + admin + supplier + hub portals
#   powershell -ExecutionPolicy Bypass -File scripts\run-all.ps1 -Mobile   -> the same, plus the buyer mobile app (Flutter)
# Fixed ports, so the links never move:
#   API        http://localhost:4000
#   Storefront http://localhost:3000
#   Admin      http://localhost:5173
#   Supplier   http://localhost:5174
#   Hub        http://localhost:5175
param([switch]$Mobile, [switch]$Migrate)

$root = Split-Path -Parent $PSScriptRoot
function Start-Window($title, $dir, $cmd) {
  $full = Join-Path $root $dir
  if (-not (Test-Path $full)) { Write-Host "skip      $title ($dir not found)" -ForegroundColor Yellow; return }
  Start-Process powershell -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle = 'LEAP $title'; Set-Location '$full'; $cmd"
  Write-Host "started   $title" -ForegroundColor Green
}

# 1) the API first (everything else talks to it); -Migrate runs the database migrations before it starts
$apiCmd = if ($Migrate) { 'npm run migrate; npm run dev' } else { 'npm run dev' }
Start-Window 'API :4000' 'services\api' $apiCmd
Start-Sleep -Seconds 4

# 2) the website and the three portals
Start-Window 'Storefront :3000' 'apps\web-storefront' 'npm run dev -- -p 3000'
Start-Window 'Admin :5173' 'apps\admin-dashboard' 'npm run dev -- --port 5173 --strictPort'
Start-Window 'Supplier :5174' 'apps\supplier-portal' 'npm run dev -- --port 5174 --strictPort'
Start-Window 'Hub :5175' 'apps\hub-portal' 'npm run dev -- --port 5175 --strictPort'

# 3) the buyer mobile app (needs Flutter, and an Android emulator or a phone already connected)
#    An Android emulator reaches the PC's API at 10.0.2.2, not localhost.
if ($Mobile) {
  Start-Window 'Mobile app' 'apps\mobile' 'flutter pub get; flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000 --dart-define=STOREFRONT_URL=http://10.0.2.2:3000'
}

Write-Host ''
Write-Host 'Open:  Storefront http://localhost:3000   Admin http://localhost:5173   Supplier http://localhost:5174   Hub http://localhost:5175'
Start-Sleep -Seconds 8
Start-Process 'http://localhost:3000'
Start-Process 'http://localhost:5173'
Start-Process 'http://localhost:5174'
Start-Process 'http://localhost:5175'
