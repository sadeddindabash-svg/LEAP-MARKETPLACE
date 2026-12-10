# collect-logos.ps1: gathers the LEAP logo and the brand logos into leap-logos.zip (no passwords or keys involved)
$out = "$env:USERPROFILE\Downloads\leap-logos"
New-Item -ItemType Directory -Force -Path $out | Out-Null
$api = 'https://api.leapautoparts.com'

# 1) LEAP logo files from the repo
Get-ChildItem -Path 'D:\LEAP-MARKETPLACE\apps' -Recurse -File -Include 'leap-logo*' -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -notmatch 'node_modules|dist|build' } |
  ForEach-Object { Copy-Item $_.FullName (Join-Path $out $_.Name) -Force; Write-Host ('LEAP logo: ' + $_.Name) }

# 2) Brand logos from the public brand list
$res = Invoke-RestMethod -Uri ($api + '/fitment/brands')
$list = if ($res.brands) { $res.brands } elseif ($res.items) { $res.items } else { $res }
$want = 'changan','haval','chery','jetour','mg','geely'
foreach ($b in $list) {
  $name = [string]$b.name
  $key = $name.ToLower().Trim()
  if ($want -notcontains $key) { continue }
  $u = [string]$b.photoUrl
  if (-not $u) { Write-Host ('No logo uploaded: ' + $name); continue }
  if ($u -notmatch '^https?:') { $u = $api + $u }
  $ext = [IO.Path]::GetExtension(($u -split '\?')[0]); if (-not $ext) { $ext = '.png' }
  Invoke-WebRequest -Uri $u -OutFile (Join-Path $out ($key + $ext)) -UseBasicParsing
  Write-Host ('Brand logo: ' + $name)
}

Compress-Archive -Path "$out\*" -DestinationPath "$env:USERPROFILE\Downloads\leap-logos.zip" -Force
Write-Host 'Done: Downloads\leap-logos.zip'
